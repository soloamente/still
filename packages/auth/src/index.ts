import { expo } from "@better-auth/expo";
import { passkey } from "@better-auth/passkey";
import { checkout, polar, portal } from "@polar-sh/better-auth";
import { db } from "@still/db";
import * as schema from "@still/db/schema/auth";
import { patronSteamConnection } from "@still/db/schema/game";
import { env } from "@still/env/server";
import type { BetterAuthOptions, BetterAuthPlugin } from "better-auth";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
	admin as adminPlugin,
	emailOTP,
	lastLoginMethod,
} from "better-auth/plugins";
import { eq } from "drizzle-orm";
import type { ReactElement } from "react";

import { ConfirmEmailCodeEmail } from "./emails/confirm-email-code";
import { DeleteAccountEmail } from "./emails/delete-account";
import { renderAuthEmail } from "./emails/render-email";
import { ResetPasswordEmail } from "./emails/reset-password";
import { SignInCodeEmail } from "./emails/sign-in-code";
import { VerifyEmail } from "./emails/verify-email";
import {
	generateAppleClientSecret,
	hasAppleOAuthCredentials,
} from "./lib/apple-oauth-config";
import { deleteUserBlobAssets } from "./lib/delete-user-cleanup";
import { hasDiscordOAuthCredentials } from "./lib/discord-activity-config";
import {
	handleDiscordAccountLinked,
	handleDiscordAccountUnlinked,
	kickDiscordPresenceGuildOnUserDelete,
} from "./lib/discord-oauth-callback";
import { emailChangeGuard } from "./lib/email-change-guard";
import { polarClient } from "./lib/payments";
import { buildPolarCheckoutProducts } from "./lib/polar-checkout-products";
import { sendEmail } from "./lib/send-email";
import { sessionGeoFromHeaders } from "./lib/session-geo";
import {
	EMAIL_SIGN_IN_CODE,
	passkeyRelyingParty,
	resolveExtraLoginMethod,
	shouldSendEmailOtp,
} from "./lib/sign-in-methods";
import {
	buildOAuthSocialProviders,
	discordScopeGrantsGuildJoin,
	enabledSocialProviderIds,
	type SignInProviderId,
	signInProviderIds,
} from "./lib/social-providers";
import { steamSignIn } from "./lib/steam-sign-in-plugin";
import { ac, roles } from "./permissions";

// Named so `createAuth`'s declaration output can reference the passkey
// plugin's WebAuthn types (TS2883 otherwise).
export type {
	AuthenticationResponseJSON,
	PublicKeyCredentialCreationOptionsJSON,
	PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/server";

/** Render a React Email template and send html + plain-text via Resend. */
async function sendAuthEmail(
	to: string,
	element: ReactElement,
	subject: string,
): Promise<void> {
	const rendered = await renderAuthEmail(element, subject);
	await sendEmail({
		to,
		subject: rendered.subject,
		html: rendered.html,
		text: rendered.text,
	});
}

/**
 * The Polar plugin is opt-in: registering it unconditionally means every
 * sign-up tries to create a Polar customer, which 401s the moment the
 * access token is missing or scoped to a different sandbox/org. We only
 * mount it when both required env vars are present.
 */
function buildPolarPlugin(): BetterAuthPlugin | null {
	if (!env.POLAR_ACCESS_TOKEN || !env.POLAR_SUCCESS_URL || !polarClient) {
		return null;
	}
	return polar({
		client: polarClient,
		createCustomerOnSignUp: true,
		enableCustomerPortal: true,
		use: [
			checkout({
				products: buildPolarCheckoutProducts(),
				successUrl: env.POLAR_SUCCESS_URL,
				authenticatedUsersOnly: true,
			}),
			portal(),
		],
	});
}

/**
 * Sign-in buttons for /sign-in and /sign-up (public, no secrets): configured
 * OAuth providers, then Steam (linked accounts only — the web hides it on sign-up).
 */
export function enabledSignInProviders(): SignInProviderId[] {
	return signInProviderIds(
		enabledSocialProviderIds(env, { hasApple: hasAppleOAuthCredentials() }),
	);
}

/** Steam sign-in lookup: the Sense user who connected this Steam account. */
async function findUserIdBySteamId(steamId: string): Promise<string | null> {
	const [row] = await db
		.select({ userId: patronSteamConnection.userId })
		.from(patronSteamConnection)
		.where(eq(patronSteamConnection.steamId, steamId))
		.limit(1);
	return row?.userId ?? null;
}

/**
 * Sign in with Apple — only registered when the .p8 credentials exist. The
 * entry is an async provider function (not a static object) because Apple's
 * client secret is a short-lived ES256 JWT that must be minted on demand.
 */
function buildAppleSocialProviders(): BetterAuthOptions["socialProviders"] {
	if (!hasAppleOAuthCredentials()) return undefined;
	return {
		apple: async () => ({
			clientId: env.APPLE_CLIENT_ID as string,
			clientSecret: await generateAppleClientSecret(),
			// Native iOS sends the bundle ID as the token audience, not the
			// Services ID — without this, idToken sign-in fails aud validation.
			...(env.APPLE_APP_BUNDLE_IDENTIFIER
				? { appBundleIdentifier: env.APPLE_APP_BUNDLE_IDENTIFIER }
				: {}),
		}),
	};
}

/**
 * Guild join + profile prefs after Discord account link/unlink. Only for links
 * that granted `guilds.join` (Settings → Connect Discord): a plain "Continue with
 * Discord" sign-in must not join the Presence guild or re-enable activity.
 */
function buildDiscordDatabaseHooks(): BetterAuthOptions["databaseHooks"] {
	if (!hasDiscordOAuthCredentials()) return undefined;
	return {
		account: {
			create: {
				after: async (account) => {
					if (account.providerId !== "discord") return;
					if (!discordScopeGrantsGuildJoin(account.scope)) return;
					await handleDiscordAccountLinked({
						userId: account.userId,
						discordAccountId: account.accountId,
						accessToken: account.accessToken,
					});
				},
			},
			update: {
				after: async (account) => {
					if (account.providerId !== "discord") return;
					if (!discordScopeGrantsGuildJoin(account.scope)) return;
					await handleDiscordAccountLinked({
						userId: account.userId,
						discordAccountId: account.accountId,
						accessToken: account.accessToken,
					});
				},
			},
			delete: {
				before: async (account) => {
					if (account.providerId !== "discord") return;
					await handleDiscordAccountUnlinked({
						userId: account.userId,
						discordAccountId: account.accountId,
					});
				},
			},
		},
	};
}

/** Session geo fill (always on) plus the Discord account hooks (when configured). */
function buildDatabaseHooks(): BetterAuthOptions["databaseHooks"] {
	return {
		...buildDiscordDatabaseHooks(),
		session: {
			create: {
				before: async (session, context) => {
					const geo = sessionGeoFromHeaders(context?.headers);
					if (!geo) return;
					return {
						data: { ...session, geoCity: geo.city, geoCountry: geo.country },
					};
				},
			},
		},
	};
}

export function createAuth() {
	const polarPlugin = buildPolarPlugin();
	// Each provider is opt-in on its own env vars; merge whichever are configured
	// and leave `socialProviders` out entirely when none is.
	const mergedSocialProviders = {
		...buildOAuthSocialProviders(env),
		...buildAppleSocialProviders(),
	};
	const socialProviders =
		Object.keys(mergedSocialProviders).length > 0
			? mergedSocialProviders
			: undefined;
	const databaseHooks = buildDatabaseHooks();
	const isDevelopment = env.NODE_ENV === "development";

	return betterAuth({
		database: drizzleAdapter(db, {
			provider: "pg",

			schema: schema,
		}),
		...(socialProviders ? { socialProviders } : {}),
		databaseHooks,
		hooks: { before: emailChangeGuard },
		...(socialProviders
			? {
					account: {
						accountLinking: {
							enabled: true,
							// No `trustedProviders`: a social sign-in only attaches to an
							// existing account when the provider verified that email —
							// otherwise an unverified address could take the account over.
							// Signed-in `linkSocial` (Settings → Connect Discord) may still
							// link a different email.
							allowDifferentEmails: true,
						},
					},
				}
			: {}),
		trustedOrigins: [
			env.CORS_ORIGIN,
			"still://",
			// Required for Sign in with Apple.
			"https://appleid.apple.com",
			...(env.NODE_ENV === "development"
				? [
						// Web may be opened via localhost or 127.0.0.1 even when
						// CORS_ORIGIN is a LAN IP (phone testing against a dev machine).
						"http://localhost:3001",
						"http://127.0.0.1:3001",
					]
				: []),
		],
		emailVerification: {
			// Setup asks for an emailed code, so sign-up sends no link of its own.
			// The link is still what the "Verify your email" banner sends.
			sendOnSignUp: false,
			autoSignInAfterVerification: true,
			expiresIn: 60 * 60 * 24,
			sendVerificationEmail: async ({ user, url }) => {
				await sendAuthEmail(
					user.email,
					VerifyEmail({ url, email: user.email }),
					"Confirm your email for Sense",
				);
			},
		},
		emailAndPassword: {
			enabled: true,
			requireEmailVerification: false,
			sendResetPassword: async ({ user, url }) => {
				await sendAuthEmail(
					user.email,
					ResetPasswordEmail({ url }),
					"Reset your Sense password",
				);
			},
			resetPasswordTokenExpiresIn: 60 * 60,
		},
		user: {
			deleteUser: {
				enabled: true,
				deleteTokenExpiresIn: 60 * 60 * 24, // 24h — matches the email copy
				// Email-verified deletion: the patron clicks a link in their inbox;
				// Better Auth's callback then deletes the user row and DB cascades
				// wipe everything else.
				sendDeleteAccountVerification: async ({ user: target, url }) => {
					await sendAuthEmail(
						target.email,
						DeleteAccountEmail({ url }),
						"Confirm your Sense account deletion",
					);
				},
				beforeDelete: async (target) => {
					await deleteUserBlobAssets(target.id);
					await kickDiscordPresenceGuildOnUserDelete(target.id);
				},
			},
		},
		secret: env.BETTER_AUTH_SECRET,
		baseURL: env.BETTER_AUTH_URL,
		session: {
			// Short signed cookie cache — cuts Neon reads on hot polling paths
			// (presence, Discord activity). Security-sensitive routes bypass via
			// `freshContext` / `disableCookieCache`.
			cookieCache: {
				enabled: true,
				maxAge: 5 * 60,
			},
			additionalFields: {
				geoCity: { type: "string", required: false, input: false },
				geoCountry: { type: "string", required: false, input: false },
			},
		},
		advanced: {
			defaultCookieAttributes: {
				/**
				 * Local mobile QA commonly runs over plain HTTP on a LAN IP
				 * (e.g. http://192.168.x.x:3001). `SameSite=None` requires
				 * `Secure=true`, and secure cookies are rejected on HTTP, which
				 * causes sign-in/sign-up loops because the session never persists.
				 */
				sameSite: isDevelopment ? "lax" : "none",
				secure: !isDevelopment,
				httpOnly: true,
			},
		},
		plugins: [
			// Order matters: expo() must come before any plugin that schedules
			// post-signup work so its session bridge is initialized.
			expo(),
			adminPlugin({
				ac,
				roles,
				defaultRole: "user",
				// Users holding these roles may call the admin API endpoints.
				adminRoles: ["owner", "admin"],
				// Impersonated sessions auto-expire after 1 hour — better-auth's
				// native time-boxed impersonation (no custom session code needed).
				impersonationSessionDuration: 3600,
			}),
			// "Last used" hint on /sign-in — cookie only, no DB column. A code
			// sign-in counts as "email".
			lastLoginMethod({
				customResolveMethod: (ctx) => resolveExtraLoginMethod(ctx.path),
			}),
			// 6-digit email codes, for signing in and for confirming the address
			// during setup. Sign-up is open, so a sign-in code for a new email
			// creates the account. Codes are stored hashed.
			emailOTP({
				otpLength: EMAIL_SIGN_IN_CODE.length,
				expiresIn: EMAIL_SIGN_IN_CODE.expiresInSeconds,
				allowedAttempts: EMAIL_SIGN_IN_CODE.allowedAttempts,
				storeOTP: "hashed",
				// Only before the address is confirmed: see `emailChangeGuard`.
				changeEmail: { enabled: true },
				sendVerificationOTP: async ({ email, otp, type }) => {
					if (!shouldSendEmailOtp(type)) return;
					if (type !== "sign-in") {
						await sendAuthEmail(
							email,
							ConfirmEmailCodeEmail({ code: otp }),
							"Your Sense code",
						);
						return;
					}
					await sendAuthEmail(
						email,
						SignInCodeEmail({ code: otp }),
						"Your Sense sign-in code",
					);
				},
			}),
			// WebAuthn passkeys, bound to the web host (migration 0056).
			passkey(passkeyRelyingParty(env.BETTER_AUTH_URL)),
			// Steam OpenID sign-in for accounts that connected Steam in Settings.
			steamSignIn({ findUserIdBySteamId }),
			...(polarPlugin ? [polarPlugin] : []),
		],
	});
}

export const auth = createAuth();

// HTTP guard for BA admin mutations that skip Sense `outranks` (staff routes only).
export {
	BLOCKED_AUTH_ADMIN_HTTP_PATHS,
	matchBlockedAuthAdminHttpPath,
	maybeBlockAuthAdminHttp,
} from "./auth-admin-http-guard";
