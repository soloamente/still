/**
 * Social sign-in providers, each opt-in on its own env vars. Pure (takes an env
 * object) so the list can be unit-tested and shared with `GET /api/auth-providers`.
 */

/** Display order on /sign-in and /sign-up (most used first). */
export const SOCIAL_PROVIDER_ORDER = [
	"google",
	"apple",
	"discord",
	"github",
	"twitch",
	"twitter",
] as const;

export type SocialProviderId = (typeof SOCIAL_PROVIDER_ORDER)[number];

/** OAuth providers configured from a plain id + secret pair (Apple mints a JWT instead). */
type SimpleProviderId = Exclude<SocialProviderId, "apple">;

export type SocialProviderEnv = Partial<
	Record<
		| "GOOGLE_CLIENT_ID"
		| "GOOGLE_CLIENT_SECRET"
		| "GITHUB_CLIENT_ID"
		| "GITHUB_CLIENT_SECRET"
		| "TWITTER_CLIENT_ID"
		| "TWITTER_CLIENT_SECRET"
		| "TWITCH_AUTH_CLIENT_ID"
		| "TWITCH_AUTH_CLIENT_SECRET"
		| "DISCORD_CLIENT_ID"
		| "DISCORD_CLIENT_SECRET",
		string | undefined
	>
>;

/**
 * Twitch login uses `TWITCH_AUTH_*`, not IGDB's `TWITCH_CLIENT_*`, so setting up
 * game data never shows a Twitch button whose redirect URI isn't registered.
 */
const CREDENTIAL_KEYS: Record<
	SimpleProviderId,
	readonly [keyof SocialProviderEnv, keyof SocialProviderEnv]
> = {
	google: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
	discord: ["DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET"],
	github: ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"],
	twitch: ["TWITCH_AUTH_CLIENT_ID", "TWITCH_AUTH_CLIENT_SECRET"],
	twitter: ["TWITTER_CLIENT_ID", "TWITTER_CLIENT_SECRET"],
};

type ProviderCredentials = { clientId: string; clientSecret: string };

function credentialsFor(
	env: SocialProviderEnv,
	id: SimpleProviderId,
): ProviderCredentials | null {
	const [idKey, secretKey] = CREDENTIAL_KEYS[id];
	const clientId = env[idKey]?.trim();
	const clientSecret = env[secretKey]?.trim();
	return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/**
 * Better Auth `socialProviders` entries for every configured id + secret provider.
 * Discord keeps the default scopes (`identify`, `email`): `guilds.join` is only
 * requested by `linkSocial` from Settings → Connect Discord.
 */
export function buildOAuthSocialProviders(
	env: SocialProviderEnv,
): Partial<Record<SimpleProviderId, ProviderCredentials>> {
	const entries = (Object.keys(CREDENTIAL_KEYS) as SimpleProviderId[])
		.map((id) => [id, credentialsFor(env, id)] as const)
		.filter((entry): entry is [SimpleProviderId, ProviderCredentials] =>
			Boolean(entry[1]),
		);
	return Object.fromEntries(entries);
}

/** Enabled provider ids in display order (public — no secrets). */
export function enabledSocialProviderIds(
	env: SocialProviderEnv,
	{ hasApple }: { hasApple: boolean },
): SocialProviderId[] {
	return SOCIAL_PROVIDER_ORDER.filter((id) =>
		id === "apple" ? hasApple : credentialsFor(env, id) !== null,
	);
}

/**
 * Every sign-in button on /sign-in: the configured OAuth providers, then Steam.
 * Steam uses OpenID 2.0 (no keys) and signs in linked accounts only, so it is
 * always offered on /sign-in and never on /sign-up (the web filters by mode).
 */
export type SignInProviderId = SocialProviderId | "steam";

export function signInProviderIds(
	social: readonly SocialProviderId[],
): SignInProviderId[] {
	return [...social, "steam"];
}

/** Better Auth stores granted scopes comma-joined; tolerate spaces too. */
export function discordScopeGrantsGuildJoin(
	scope: string | null | undefined,
): boolean {
	if (!scope) return false;
	return scope.split(/[\s,]+/).includes("guilds.join");
}
