# Sense: Episode night

**Status:** Draft for review
**Date:** 2026-12-14
**Topic:** Bring people back on the day their next episode airs: a live card edge, one notification, a calendar feed
**Related:** [`2026-11-05-home-films-and-shows-design.md`](./2026-11-05-home-films-and-shows-design.md), [`2026-06-16-notifications-inbox-realtime-design.md`](./2026-06-16-notifications-inbox-realtime-design.md)

## Problem

People who follow a series have a real reason to open Sense every week, and Sense does not tell them.

- `syncTvNewEpisodeNotifications` is only called by the local development scheduler. Nothing in the repository starts it in production.
- There is no push notification, web manifest or service worker.
- The Continue watching card shows "Episode 6" the same way whether it is out or three weeks away.

## Goals and limits

- On the day an episode airs, a person who follows the show hears about it once, at a reasonable hour.
- The card shows at a glance: waiting, today, out, or catching up.
- Recording that you watched it takes one tap.
- The notification plumbing is reusable by Match and the weekly ticket.

Out of scope: live activity on phones, marking watched from inside a notification, push for other notification kinds, the iPhone app.

## Decisions

| Topic | Decision |
|---|---|
| Time | Days only. TMDb gives an air date, never a time. Never write "in 4 hours" or "at 9 pm" |
| Wording | "airs today", not "out now". A US show can reach Europe some hours later |
| Who hears | Shows marked watching or rewatching, with alerts on for the show, at most 3 aired episodes behind |
| How often | One notification a day per person, grouping every show that airs that day |
| When | Between 15:00 and 21:00 in the person's own time zone |
| Spoilers | Notifications and calendar entries carry the show and episode number, never the episode title |
| Price | Free. New-episode alerts are already free |
| Tone | No guilt, no countdown pressure, no "you're falling behind" |

## 1. The card

The edge of the poster carries information, so it is a deliberate exception to the "no borders" rule. It is one SVG path drawn over the poster frame. The poster itself is never filtered or covered.

| State | When | Edge | Text |
|---|---|---|---|
| Waiting | Next episode has a future date | Fills clockwise from the last air date to the next | "In 3 days" |
| Today | Air date is today, local calendar | Full, with one soft light travelling around it | "Today" |
| Out | Aired in the last 7 days, not watched | Full and still | "New" |
| Catching up | Anything else | None | Season progress bar, as now |

- The edge takes a colour sampled from the poster, with the theme's foreground as fallback and a minimum contrast against the card.
- Only "Today" moves. It pauses off screen. With reduced motion, "Today" is full and still.
- Without a previous air date, such as before a season premiere, Waiting shows the date text and no edge.
- Today and Out show a check button: **Watched**. It calls the existing `POST /api/tv-watch/:id/episodes` for that exact episode, offers Undo through the existing `DELETE`, and moves the card to its next state. The button sits beside the link, never inside it. Like the episode list, it checks the episode off and does not ask for a rating.
- The rail sorts Today, then Out, then Catching up by recent use, then Waiting by nearest date.
- Waiting cards have no Watched button. Today, an unaired episode looks ready to watch.

The state is a pure function, `episodeNight(nextEpisode, today)`, used by the card and covered by tests.

The card needs no new table. `GET /api/tv-watch/me` already returns the next episode's air date; it gains `previousAirDate`.

The episode that finishes a season is the exception to Undo. Checking it off also writes the season to the diary, and unchecking it would leave that entry behind. The message says the season is in the diary and links to the show.

The rail still loads the 12 most recently used shows. A show airing today outside those 12 is caught by the alert, not the card.

## 2. Episode dates

New table `tv_episode_air`: `tv_id`, `season_number`, `episode_number`, `air_date`. Unique on show, season and episode. When a show was last refreshed lives on `tv.episode_air_checked_at`, so a show with no dated episodes is not asked again every run.

**Behind.** Someone counts as at most 3 episodes behind when, in the airing season, 3 or fewer earlier episodes are unwatched, and they have watched into that season or the one before it (any show in its first season qualifies).

It holds episodes from 14 days ago to 60 days ahead, plus the latest aired one, only for shows someone follows. Each show is refreshed at most once a day: one TMDb show request, plus one season request when an episode is upcoming. Refreshing replaces that show's rows, so a moved or cancelled date corrects itself. The alert and the calendar read this table, so neither loads the large `tv.tmdb_json` column.

## 3. Running it in production

The realtime Worker is already deployed and shares a secret with the server. It gets a Cron Trigger every 6 hours and calls `POST /api/jobs/episode-night` with that secret.

- Every time zone has exactly one run inside its 15:00 to 21:00 window, so four runs a day cover everyone.
- The server works in pages of 40 shows and returns a cursor. The Worker calls again until there is none. This stays inside Worker request limits.
- A missed run skips that group for the day. It never sends late the next morning.
- The job is safe to run twice: see deduplication below.

## 4. Notifications

**Deduplication.** `notification` gets a nullable `dedupe_key`, unique per user. Episode night uses `episode-night:<local date>`. A push is sent only when the inbox row was really inserted. All pages are read before sending, so a person whose shows fall on two pages still gets one notification.

**First run.** Only episodes airing on the person's current local date count, so turning this on cannot send a backlog. The old 21-day job is removed.

**Time zone.** `profile.time_zone` stores the browser's zone, updated when it changes. Without one, the person's zone is treated as UTC.

**Copy.**

- One show: "Severance airs today" / "Season 2, episode 6"
- Several: "3 of your shows air today" / "Severance, The Bear, Slow Horses"
- Whole season on one date: "Slow Horses season 5 airs today"

Tapping one show opens its progress section. Tapping a group opens Home.

**Push.** New table `push_subscription`: `user_id`, unique `endpoint`, `p256dh`, `auth`, `created_at`. Sending uses `@block65/webcrypto-web-push` (MIT), which is described as working on Workers, Bun and Node.

- Endpoints must be `https` on a known push service host, so the server cannot be made to call other addresses.
- A 404 or 410 deletes the subscription. Other failures are logged and not retried that day.
- Signing out removes that device's subscription.
- `sw.js` only shows notifications and opens same-origin links. It caches nothing.

**Asking.** Never on page load. After someone marks an episode watched and that show has a dated next episode, a small card asks: "Want to know when the next one airs?" with **Tell me** and **Not now**. "Not now" is remembered and the offer moves to Settings. The browser prompt appears only after **Tell me**.

**iPhone.** Web push works there only when Sense is on the Home Screen. This adds a web manifest, and Safari on iPhone sees a short how-to in place of a button that cannot work.

**Settings.** Notifications gains "On this device" with the current state and an off switch. The existing "New TV episodes" switch still controls the kind.

## 5. Calendar feed

Settings offers **Add to calendar**, which creates a private address such as `/api/calendar/<token>.ics`, with buttons for Google and Apple Calendar.

- All-day entries for the next 60 days: episodes of followed shows, and watchlist films with a known release date.
- The token is 32 random bytes, stored as a hash. **Reset link** replaces it and the old address stops working. Unknown tokens get a plain 404.
- Responses are cached for 6 hours. Calendar apps refresh on their own schedule, and the page says so.

## 6. Other stalled alerts

Streaming alerts, favourite people and badge checks have the same production gap. They use the same route pattern, once a day, switched on one at a time after Episode night is stable. Each must first prove that its first run records the current state without sending old news.

## Measuring it

`product_event` records: alerts turned on, notification opened, episode marked from the card, alerts turned off.

- Working: many people who turned alerts on mark the episode within 48 hours.
- Not working: more than 1 in 10 turn alerts off within 30 days. Then send less, not more.

## Testing

- Pure tests: card state, edge fill, rail order, local date and send window across time zones and clock changes, grouping and copy, calendar text escaping.
- Server tests: running the job twice sends once, people 4 or more behind are skipped, alerts off is respected, an expired subscription is deleted, unknown push hosts are refused, the route refuses a missing secret.
- Browser: each card state on phone and desktop in light and dark, Watched and Undo, reduced motion, a real push in Chrome.

## Build order

1. The card. Visible straight away, with no new table or permissions.
2. Episode dates, the scheduled run and the inbox alert.
3. Push, the ask, and Settings.
4. Calendar feed.
5. The other stalled alerts, one at a time.

## Needed from the owner

- Approve database migrations before they run on the live database.
- Deploy the realtime Worker and add the push keys to production.
