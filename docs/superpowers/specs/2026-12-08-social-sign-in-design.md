# Social sign-in + last-used hint (piece 2 of 4)

Date: 2026-12-08 · Status: approved

Follows piece 1 (`2026-12-08-auth-forms-a11y-design.md`). Next: 3 = passkeys + email code, 4 = Steam.

## Decision: open sign-up

Sign-up is **open** for every method (email and social). The waitlist + invite-code gate planned in AGENTS.md is **dropped** — do not rebuild it.

## Server (`packages/auth`, `apps/server`)

1. Env-gated providers, one builder each, merged into `socialProviders`:
   - Discord (`DISCORD_CLIENT_ID/SECRET`), Apple (existing `APPLE_*`)
   - Google (`GOOGLE_CLIENT_ID/SECRET`), GitHub (`GITHUB_CLIENT_ID/SECRET`), X (`TWITTER_CLIENT_ID/SECRET`)
   - Twitch (`TWITCH_AUTH_CLIENT_ID/SECRET`) — separate from IGDB's `TWITCH_CLIENT_ID` so game data never turns on a login button.
2. `GET /api/auth-providers` → `{ providers: SocialProviderId[] }` (enabled ids, fixed display order). Public, no secrets.
3. Discord:
   - Sign-in scope is Better Auth's default (`identify`, `email`). `guilds.join` is requested only by `linkSocial` from **Connect Discord** (`scopes: ["guilds.join"]`).
   - The account create/update hooks run the Presence guild join + activity prefs only when the account's granted `scope` includes `guilds.join`.
4. Account linking: enabled, **no `trustedProviders`** (auto-link only when the provider verified the email). `allowDifferentEmails` stays for the signed-in Settings link.
5. `lastLoginMethod()` plugin (cookie only — no DB column) on server and client.

## Web

6. `SocialSignInButtons` on `/sign-in` and `/sign-up` above the email form with an "or" divider. Up to 2 full-width "Continue with X" buttons; the rest become a row of icon buttons with accessible names. `callbackURL` = `from` (or `/home`), `newUserCallbackURL` = `/onboarding`, `errorCallbackURL` = current auth page. Provider errors (`?error=`) render as `role="alert"`. The pressed button shows a spinner + sr-only "Opening Google…".
7. "Last used" pill on the last method (`authClient.getLastUsedLoginMethod()`), included in the button's accessible name. Email counts.
8. On `/sign-up`, social buttons carry "By continuing you agree to the Terms and Privacy Policy".
9. Social sign-ups capture the referral cookie on `/onboarding`.
10. AGENTS.md: sign-up is open; remove the invite-only notes.

## Testing

- Unit: provider list builder (env → ids, order, Twitch not enabled by IGDB key), Discord scope check, error-code → copy mapping.
- Browser: buttons hidden with no keys; with a fake key the button renders and redirects to the provider; `?error=` shows the alert; last-used pill after an email sign-in.

## Ops

Create OAuth apps per provider and set keys in `apps/server/.env`. Redirect URI: `{BETTER_AUTH_URL}/api/auth/callback/{provider}`.
