import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint, originCheck } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import * as z from "zod";

import {
	buildSteamOpenIdRedirectUrl,
	validateSteamOpenIdCallbackParams,
	verifySteamOpenIdCallback,
} from "./steam-openid";
import {
	parseSteamSignInState,
	pickOpenIdParams,
	STEAM_SIGN_IN_CALLBACK_PATH,
	STEAM_SIGN_IN_STATE_MAX_AGE_SECONDS,
	type SteamSignInError,
	serializeSteamSignInState,
	steamSignInErrorRedirect,
	steamSignInRealm,
	steamSignInReturnTo,
} from "./steam-sign-in";

const STATE_COOKIE = "steam_sign_in_state";
const DEFAULT_CALLBACK_URL = "/home";

export interface SteamSignInOptions {
	/** The Sense user linked to this Steam ID (Settings → Connect Steam), or null. */
	findUserIdBySteamId: (steamId: string) => Promise<string | null>;
}

/**
 * Steam sign-in over OpenID 2.0 for accounts that already connected Steam.
 * Steam shares no email, so there is no sign-up here.
 *
 * - `GET /sign-in/steam?callbackURL=` → signed state cookie, redirect to Steam.
 * - `GET /steam/callback` → verify with Steam, find the linked user, start the
 *   session, redirect to `callbackURL` (errors → `/sign-in?error=…`).
 */
export function steamSignIn(options: SteamSignInOptions) {
	return {
		id: "steam-sign-in",
		endpoints: {
			signInSteam: createAuthEndpoint(
				"/sign-in/steam",
				{
					method: "GET",
					query: z.object({ callbackURL: z.string().optional() }),
					use: [
						originCheck((ctx) =>
							ctx.query?.callbackURL
								? decodeURIComponent(ctx.query.callbackURL)
								: "/",
						),
					],
				},
				async (ctx) => {
					const nonce = crypto.randomUUID().replaceAll("-", "");
					const callbackURL = ctx.query.callbackURL
						? decodeURIComponent(ctx.query.callbackURL)
						: DEFAULT_CALLBACK_URL;
					const cookie = ctx.context.createAuthCookie(STATE_COOKIE, {
						maxAge: STEAM_SIGN_IN_STATE_MAX_AGE_SECONDS,
					});
					await ctx.setSignedCookie(
						cookie.name,
						serializeSteamSignInState({ nonce, callbackURL }),
						ctx.context.secret,
						cookie.attributes,
					);
					throw ctx.redirect(
						buildSteamOpenIdRedirectUrl({
							returnTo: steamSignInReturnTo(ctx.context.baseURL, nonce),
							realm: steamSignInRealm(ctx.context.baseURL),
						}),
					);
				},
			),
			steamSignInCallback: createAuthEndpoint(
				STEAM_SIGN_IN_CALLBACK_PATH,
				{
					method: "GET",
					query: z.record(z.string(), z.string()),
				},
				async (ctx) => {
					const baseURL = ctx.context.baseURL;
					const cookie = ctx.context.createAuthCookie(STATE_COOKIE, {
						maxAge: STEAM_SIGN_IN_STATE_MAX_AGE_SECONDS,
					});
					const state = parseSteamSignInState(
						await ctx.getSignedCookie(cookie.name, ctx.context.secret),
					);
					// One use only — clear before any outcome.
					ctx.setCookie(cookie.name, "", { ...cookie.attributes, maxAge: 0 });
					const fail = (error: SteamSignInError) =>
						ctx.redirect(steamSignInErrorRedirect(baseURL, error));

					const nonce = ctx.query.nonce ?? "";
					if (!state || nonce !== state.nonce) throw fail("steam_failed");

					const params = pickOpenIdParams(ctx.query);
					const isShapeValid = validateSteamOpenIdCallbackParams({
						params,
						expectedReturnTo: steamSignInReturnTo(baseURL, state.nonce),
						expectedNonce: state.nonce,
					});
					if (!isShapeValid) throw fail("steam_failed");

					const steamId = await verifySteamOpenIdCallback(params).catch(
						(error: unknown) => {
							ctx.context.logger.error("Steam OpenID verify failed", error);
							return null;
						},
					);
					if (!steamId) throw fail("steam_failed");

					const userId = await options.findUserIdBySteamId(steamId);
					if (!userId) throw fail("steam_not_linked");

					const user = await ctx.context.internalAdapter.findUserById(userId);
					if (!user) throw fail("steam_not_linked");

					// Session hooks (e.g. admin ban check) may throw — report, don't crash.
					const session = await ctx.context.internalAdapter
						.createSession(user.id)
						.catch((error: unknown) => {
							ctx.context.logger.error("Steam sign-in session failed", error);
							return null;
						});
					if (!session) throw fail("steam_failed");

					await setSessionCookie(ctx, { session, user });
					throw ctx.redirect(new URL(state.callbackURL, baseURL).toString());
				},
			),
		},
	} satisfies BetterAuthPlugin;
}
