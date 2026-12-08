# Steam sign-in (piece 4 of 4)

Date: 2026-12-08 · Status: approved (option A: linked accounts only)

Follows piece 3 (`2026-12-08-passkeys-email-code-design.md`).

## Decision

Steam OpenID 2.0 returns only a Steam ID — no email. Every Sense account is built on an email, so **Steam sign-in works only for a Sense account that already connected Steam** (Settings → Games, table `patron_steam_connection`). There is no sign-up with Steam; the button shows on **`/sign-in`** only.

## Server

- **Shared OpenID helpers** move to `packages/auth/src/lib/steam-openid.ts` (endpoint, claimed-id parse, redirect URL, callback param check, `check_authentication` verify). `apps/server/src/lib/game-steam-openid.ts` re-exports them, so the Settings connect flow and sign-in share one copy.
- **Better Auth plugin** `steamSignIn({ findUserIdBySteamId })` (`packages/auth/src/lib/steam-sign-in-plugin.ts`):
  - `GET /sign-in/steam?callbackURL=` — `originCheck` on `callbackURL`; sets a signed, httpOnly, 10-minute state cookie `{ nonce, callbackURL }`; redirects to Steam with `return_to = {baseURL}/steam/callback?nonce=…` and `realm = {web origin}`.
  - `GET /steam/callback` — reads + clears the state cookie, checks the nonce and `return_to`, verifies with Steam (`check_authentication`), finds the linked user, creates the session (`internalAdapter.createSession` + `setSessionCookie`), redirects to `callbackURL`.
  - Failures redirect to `/sign-in?error=…`: `steam_not_linked` (verified, no linked account), `steam_failed` (anything else: bad state, verification failed, session error).
  - Last-used hint: Better Auth's default resolver already maps `/steam/callback` → `steam`.
- `/api/auth-providers` always includes `steam` (OpenID needs no keys).

## One Steam account, one Sense account

- **Migration `0057_steam_id_unique`**: unique index on `patron_steam_connection.steam_id` (dev database has no duplicates).
- Settings **Connect Steam** callback refuses a Steam account linked to a different Sense account and returns to Settings with `?steam=already_linked`; Settings shows "That Steam account is already connected to another Sense account."

## Web

- `steam` joins the social provider list (label **Steam**, official mark). `SocialSignInButtons` drops `steam` on `/sign-up`, and navigates to `/api/auth/sign-in/steam?callbackURL=…` instead of `signIn.social`.
- Error copy: `steam_not_linked` → "No Sense account is connected to this Steam account. Sign in another way, then connect Steam in Settings → Games."; `steam_failed` → "Steam sign-in didn't work. Try again."

## Testing

- Unit: state-cookie parse/round trip, callback validation, error mapping, provider filtering for sign-up.
- Browser: button on `/sign-in` only; error states via `?error=`. A real Steam round trip needs the user's Steam login.
