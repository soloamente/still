# Settings → Security: devices and linked accounts

**Date:** 2026-12-09 · **Status:** approved design · **Follows:** `2026-12-08-social-sign-in-design.md`, `2026-12-08-passkeys-email-code-design.md`, `2026-12-08-steam-sign-in-design.md`

## Goal

One Settings tab where a patron sees every way they can sign in and every device that is signed in, and can change both safely:

- link and unlink sign-in accounts (Google, Apple, Discord, GitHub, Twitch, X, Steam),
- set a password when they only use social sign-in,
- manage passkeys,
- see signed-in devices as drawn device cards with location, and sign them out.

New UI in this feature is built on **UI SDK** (`@ui-sdk/react` + `@ui-sdk/core`, headless, beta — pin the exact version).

## Decisions (from brainstorming)

| Question | Decision |
|---|---|
| Where it lives | New **Security** tab in Settings (`/me/settings/security`), between Appearance and Data. Passkeys move here from Profile. |
| Devices look | **Device cards**: grid of tiles, each with a small drawn device (laptop, desktop, phone, tablet). |
| Linked accounts look | **Logo grid**: brand tiles, linked ones in colour with a check, others greyed. |
| Location | **Yes**: city and country, read from hosting geo headers at sign-in. |
| UI primitives | **UI SDK** for dialogs, menus, tooltips and pending buttons. |

## Page layout

`Settings → Security`, three `MeSettingsSection` blocks, top to bottom.

### 1. Sign-in methods

Copy: **Sign-in methods** — "Ways you can get into Sense. Keep at least one."

**Logo grid.** One tile per provider whose keys the server has (the same list as `GET /api/auth-providers`). A provider the patron has already linked always shows, even if its keys were later removed, so it can still be disconnected. Order: Google, Apple, Discord, GitHub, Twitch, X, Steam.

- **Linked tile:** full-colour brand mark (the same marks as the sign-in buttons, `SocialProviderIcon`), name, green check badge. Tap opens a UI SDK **Menu** with the linked date ("Connected 4 Dec") and **Disconnect**.
- **Unlinked tile:** greyed mark and muted name. Tap starts linking.
- **Linking:** OAuth providers call `authClient.linkSocial({ provider, callbackURL: "/me/settings/security?linked=<id>" })`. Steam uses the existing `/api/games/steam/connect` flow with a new `?returnTo=security` query (stored in its signed connect cookie, allow-listed to Settings paths) so the callback lands back on Security instead of Profile. On return, the `?linked=` param plays the connect animation on that tile once and is then removed from the URL.
- **Disconnecting:** UI SDK **Alert Dialog** — "Disconnect Google? You won't be able to sign in with Google anymore." — then `authClient.unlinkAccount({ providerId })`. Steam calls a new `DELETE /api/games/steam/connection` (see below); the dialog says game sync stops, while games already synced stay in the diary.
- **Last-method lock:** if a method is the patron's only way in, Disconnect is disabled and a UI SDK **Tooltip** explains: "Google is your only way to sign in. Add a password or passkey first."
- **Discord:** the tile is plain sign-in (`identify`, `email`). The `guilds.join` scope for profile activity stays with **Connect Discord** in Profile → Discord activity. Unlinking Discord here also turns off Discord activity, since both use the same account row.

**Password row** under the grid.
- Has a password: "Password · Set" with **Change password**, which sends the existing reset-password email.
- No password: "Not set — you sign in with Google and Discord" with **Set a password**, which sends the same email (`requestPasswordReset`) and shows "Check your email for a link to set your password."

### 2. Passkeys

The existing `MePasskeys` block, moved from Profile. No behaviour change.

### 3. Devices

Copy: **Devices** — "Where you're signed in right now."

**Device cards** in a responsive grid (1 column on mobile, 2 at `sm`, 3 at `lg`). This device is always first.

Each card:
- **Drawing:** inline SVG of the device kind — laptop, desktop, phone, tablet, or unknown (generic screen). The screen has a soft gradient that slowly brightens and dims.
- **Title:** "Chrome on Windows", "Safari on iPhone", "Sense app on iPhone", or "Unknown device".
- **Meta line:** this device → pulsing green dot + "This device"; others → relative last active ("2 hours ago"). Then " · Milan, Italy" when a place is known.
- **Sign out** (not on this device): UI SDK Alert Dialog — "Sign out of Safari on iPhone? It can take up to 5 minutes to sign out everywhere." Confirm → `authClient.revokeSession({ token })`; the card shrinks, blurs and fades out, and the grid closes the gap.
- **Sign out all other devices** at the bottom (hidden when there are none): Alert Dialog, then `authClient.revokeOtherSessions()`; all other cards leave together.

The 5-minute note exists because Better Auth's `session.cookieCache` (5 minutes) lets a revoked session's cached cookie keep working until it expires.

## Motion

- All motion uses `motion/react`. With `prefers-reduced-motion`: no float, glow, pulse or exit animation (plain appear and disappear).
- Live dot: green ping on this device only.
- Screen glow: 4 s ease-in-out brightness loop, staggered per card.
- Sign out: card to `scale 0.85`, `blur 6px`, `opacity 0` over about 280 ms; the other cards reflow with `layout`.
- Link success: the tile mark goes from greyscale to colour with a small scale overshoot, then the check badge pops in.

## Data and server

### Session location (migration 0058)

- Add nullable `geo_city text` and `geo_country text` to `session`, declared as Better Auth `session.additionalFields` with `input: false`.
- Fill them in `databaseHooks.session.create.before` from request headers, first match wins:
  - Cloudflare: `cf-ipcity`, `cf-ipcountry`
  - Vercel: `x-vercel-ip-city` (URL-encoded), `x-vercel-ip-country`
- Pure helper `sessionGeoFromHeaders(headers) → { city, country } | null`: decodes, trims, and drops empty values and the unknown codes `XX` and `T1`.
- Country codes render as names with `Intl.DisplayNames`.
- **Risk to verify:** the API sits behind the web app's rewrite. Check that these headers reach Better Auth on Vercel and on Cloudflare; if not, forward them from the web proxy. If neither works, cards show no place and nothing breaks.
- Sessions created before this ships, and localhost, show no place.

### Device label

- Pure helper `describeDevice(userAgent) → { kind: "laptop" | "desktop" | "phone" | "tablet" | "unknown", browser: string | null, os: string | null, label: string }`, parsed with **bowser** (MIT).
- macOS and Windows → `laptop` (a laptop and a desktop can't be told apart; the laptop drawing is the friendlier guess). Linux and ChromeOS → `desktop`.
- The Sense iOS app's user agent → "Sense app on iPhone" or "Sense app on iPad".

### `GET /api/me/security`

One request for the whole tab. It needs a fresh session, like the other account routes.

```ts
type MeSecurityResponse = {
  devices: {
    token: string;        // passed to revokeSession; only the caller's own sessions
    current: boolean;
    kind: DeviceKind;
    label: string;
    city: string | null;
    country: string | null;
    lastActiveAt: string; // session.updatedAt
    createdAt: string;
  }[];
  methods: {
    providers: { id: SignInProviderId; linkedAt: string | null }[];
    hasPassword: boolean;  // a credential account exists
    passkeyCount: number;
  };
};
```

- Devices: the caller's unexpired `session` rows, current first, then by latest activity.
- Linked providers: `account` rows (`providerId`) plus `patron_steam_connection` for Steam.

### Last-method rule

Pure helper `canRemoveSignInMethod(methods, target) → boolean`: a method can be removed only if at least one **other** way in remains (password, a passkey, another linked OAuth account, or Steam). The UI uses it to lock Disconnect. The server enforces it too:
- Better Auth's `unlinkAccount` already refuses to remove the last `account` row (the credential row counts). Keep that default.
- New `DELETE /api/games/steam/connection` deletes the patron's `patron_steam_connection` row, refusing with 409 when Steam is their only way in. Synced wishlist and diary rows stay.

## Settings navigation

- Add **Security** (`/me/settings/security`) to the Settings nav.
- Remove the Passkeys section from Profile.
- Profile → Discord activity and Games keep their feature settings. When the account isn't linked, they point to Security.

## Privacy

Add one line to `/privacy`: Sense stores the approximate city and country of each sign-in so patrons can recognise their devices, and deletes it when that device signs out or the sign-in expires.

## Testing

- **Unit (bun):** `describeDevice` (Chrome on Windows, Safari on iPhone, iPad, Android phone, Sense iOS, junk), `sessionGeoFromHeaders` (Cloudflare, Vercel encoded city, missing, `XX`), `canRemoveSignInMethod` (only Google; Google + passkey; Steam only; password only).
- **Server:** `/api/me/security` returns only the caller's sessions and marks the current one; `DELETE /api/games/steam/connection` refuses with 409 when Steam is the last method and removes the row otherwise.
- **Browser:** the tab renders on dev; signing out a second session (another browser profile) removes its card; link and unlink with any configured provider; reduced-motion check.

## Out of scope

- Renaming devices, "new sign-in" alerts, sign-in history beyond current sessions.
- Moving existing components to UI SDK.
- Two-factor (TOTP).
