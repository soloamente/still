# Cinema card badge

One badge for films seen. It starts as a paper ticket and upgrades into better cinema cards. Approved 2026-12-23.

## Levels

| Level | Films | Object |
|---|---|---|
| Ticket | 1 | Paper, side notches, tear line |
| Member | 10 | Plain plastic, striped print |
| Premium | 50 | Thicker plastic, bold curved print |
| Deluxe | 150 | Clipped corner, magnetic stripe |
| Black | 500 | Matte black, gold foil |
| Lifetime | 1,000 | Metal that shifts colour with the light |

## Rules

- Each different film counts once. Rewatches, shows and games do not count. Removed logs do not count.
- The level and the date it was reached come from the diary on read: the date is the watch date of the 1st, 10th, 50th… film. Nothing is stored, so there is no migration, no seed and no background job. Deleting logs can lower the level.
- Visitors see the level from the films they are allowed to see, like the other counts on a profile.
- Free for everyone. It is separate from paid plans.
- It replaces the film-count badges (`watch_1` … `watch_5000`) on Achievements and profiles. Those rows and awards stay in the database.

## Data

`fetchCinemaCard(userId, viewerId)` in `apps/server/src/lib/cinema-card.ts` runs one query and returns `{ films, levels: [{ id, films, reachedAt }] }`.

- `GET /api/badges/me/cinema-card` for the signed-in person.
- `cinemaCard` in `GET /api/profiles/:handle`, null when it cannot be read, so a failure never takes the profile down.

## Web

- `lib/cinema-card/levels.ts`: names, materials, current level and next level.
- `lib/cinema-card/card-shape.ts`: the outline of each card, shared by the drawing and the 3D shape.
- `lib/cinema-card/card-artwork.ts`: draws front, back and foil on a canvas.
- `lib/cinema-card/card-scene.ts`: the three.js scene. Loaded only when the viewer opens.
- `components/gamification/cinema-card/`: still picture, viewer dialog, Achievements section, upgrade watcher.

The still picture is the same canvas drawing, so lists never load three.js. It is also what the viewer shows without 3D graphics; there a button turns the card over.

The viewer renders only while something moves. Drag spins the card with momentum, arrow keys turn it, and a button flips it. With reduced motion there is no idle drift or momentum.

After a film is logged, the app compares the level with the last one announced on this device. A new level shows a toast; its button opens the viewer, where the old card flips into the new one. Rewatches never trigger it. On a device that has announced nothing yet, only the film that lands exactly on a level counts, so an old diary or a bulk import stays quiet.
