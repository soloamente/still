# Pricing page

Status: design approved 2026-12-23.

The page sold things that don't work yet and hid things that do. The new one lists only what works on each plan and keeps promises in their own section, linked to the public roadmap.

## What the audit found

| Claim | What the code does |
| --- | --- |
| Watchlist alerts (Attuned) | Built, but `syncWatchlistStreamingAlerts` only runs from the local scheduler. Nothing in the repo triggers it in production. |
| Badge collection (Immersed) | `runEvaluator` has the same gap. Challenge and import badges are awarded straight away. |
| Private lists (Immersed) | Free. Only inviting collaborators needs Immersed. |
| Year in review ("coming soon") | Built. This year is free, earlier years need Attuned. |
| Rivalry mode ("coming soon") | Built as taste challenges and the shareable comparison. |
| Discord activity | Built. Production still has to be confirmed. |
| Import from MyAnimeList | Not built. MyAnimeList is only used to look up anime titles. |
| Mark things you own | Not built. |
| Banner frames (Immersed) | No screen shows the picker (`MeProfileExpressionSettings` is unused). |
| Theater listings (Attuned) | Browsing what's in theaters is free. Showtimes are not built. |
| Vote on features (Devoted) | The roadmap lets everyone vote, so this is no longer a plan perk. |
| Devoted, nine perks | None built as described. Devoted adds its own portrait ring and membership card today. |

## Decisions

- Four plans side by side, each led by its real membership card. A signed-in person sees their own name on it.
- Plan cards and the comparison list only working features. Promises go in "Still to come", with their roadmap status and a link.
- Devoted stays on sale as support: everything in Immersed, its own ring and card, and nothing promised as a reason to pay.
- "Popular" becomes "Our pick", because there are no numbers behind "popular".

## Data

- `apps/server/src/lib/plan-catalogue.ts` is the written source. A test fails when a feature's plan differs from the one the code enforces.
- `bun run plans:update` in `apps/server` compares it with the database and prints the difference. `--apply` saves a backup of the current rows, then writes. It never deletes a feature: retired ones are taken off every plan.
- Each planned feature has a roadmap entry with the id `plan_<key>`, which is how the pricing page finds its status. Entries that already exist are left alone, so staff edits stay.

## Moving a promise to "works today"

Set `buildStatus` to `exists` (in the staff panel, or in `plan-catalogue.ts` and run the update), and mark the roadmap entry released.
