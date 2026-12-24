# Presence status picker

People choose their own presence status by clicking the dot on their own picture.

## What it does

- Four statuses: **Online** (green), **Away** (orange moon), **Do not disturb** (red with a bar), **Appear offline** (grey ring). Each has its own shape and a text label.
- Online stays automatic: it still turns to Away when the person is idle. The other three stay until changed, on every tab and device.
- Do not disturb is only a label for now. It doesn't silence notifications.
- The dot is a button in the account menu, the phone account sheet and your own profile. The small header picture shows the status, and clicking it still opens the menu. Other people's dots are not buttons.

## Rules

- The choice is stored in the Redis hash `sense:presence:status`, not in `profile.preferences`: many endpoints send whole profile rows, which would reveal who is appearing offline. Nothing stored means Online.
- It is applied when presence is read. Heartbeats only ever send `active` or `away`, so they can't overwrite it.
- Appear offline is enforced by the server: the person is left out of online lists, title viewer lists and viewer counts, and their live activity is hidden. Only they see the `offline` state.
- If the status can't be read, live activity stays hidden.

## Code

- Shared types: `packages/realtime/src/presence-status.ts`
- Server: `apps/server/src/lib/presence-status.ts`, `PUT /api/realtime/presence/status`
- Web: `own-presence-store.ts` (rules), `own-presence.ts` (browser wiring), `presence-status-picker.tsx`
