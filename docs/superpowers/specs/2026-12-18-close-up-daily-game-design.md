# Sense: Close-up, the daily game

**Status:** Draft for review
**Date:** 2026-12-18
**Topic:** A one-minute daily guessing game that gives people a reason to open Sense on days they watch nothing
**Related:** [`2026-12-14-episode-night-design.md`](./2026-12-14-episode-night-design.md), [`2026-09-23-today-on-sense-design.md`](./2026-09-23-today-on-sense-design.md)

## Problem

Sense is good at recording what people watched, but that only matters after they watch something. On an ordinary day there is little to do, and the social parts feel empty until friends join.

Close-up gives everyone the same small puzzle each day. It works with no friends, no diary and no account.

## Goals and limits

- A round takes about a minute.
- Someone who does not recognise the picture can still work out the answer.
- The result is worth sharing and never spoils the answer.
- Finishing leads into the rest of Sense: watchlist, diary, title page.

Out of scope: an archive of past puzzles, leaderboards, paid extras, puzzles made by members, reminders by push or email, the iPhone app.

## Build order

| Step | What | Starts when |
|---|---|---|
| **1. Trial** | Five hand-made puzzles on an unlisted page | This spec is approved |
| **2. Full version** | Staff queue, history, people you follow, Home card | The trial passes |

The trial passes when **at least 6 of 10 invited people play on day five without a reminder**. "Play" means at least one guess or skip on that day's puzzle. If it fails, step 2 is not built.

Sections 1 to 5 apply to both steps.

## 1. The rules

1. The page shows a tight crop of one still and a label: **Film**, **Show** or **Game**.
2. The player searches for a title and guesses, or skips. They have five tries.
3. A wrong guess or a skip uses one try and pulls the camera back.
4. A wrong guess also shows what it has in common with the answer. A skip shows no clues.
5. The round ends on the right answer or after the fifth try. The full still and the title then appear.

Guessing the same title twice is refused and does not use a try.

| Topic | Decision |
|---|---|
| Weekly mix | Four films, two shows, one game. The game is on Saturday |
| New puzzle | Midnight in the player's own time zone |
| Streaks | "5 of 7 this week". No streak that can be lost. It never counts towards the diary streak |
| Price | Free |
| Tone | No guilt and no teasing about a loss |

## 2. The views

Five views show parts of one 16:9 still, around one focus point. Later views may shift to stay inside the picture. In the trial the browser zooms in on the unchanged still, and no cropped copy is made.

| View | Share of the still's width |
|---|---|
| 1 | 15% |
| 2 | 25% |
| 3 | 40% |
| 4 | 60% |
| 5 | 80% |
| End | 100% |

These are starting values. Each puzzle can change them, as long as every view is wider than the last.

View 1 must contain at least 480 real pixels across. A 3840-pixel still can start at 15%. A 1920-pixel still, common for games, must start at 25%.

A still cannot be used if it shows the title, a logo, credits or a watermark.

**Motion.** The old view shrinks into its place inside the new one, so it reads as one camera move. With reduced motion, the new view replaces the old one at once.

**Text description.** Each view has a short written description of what is visible, used as its alt text. It describes the picture without naming the title, a character or an actor.

## 3. The clues

Every wrong guess shows the same three lines.

| Line | Films and shows | Games |
|---|---|---|
| **Year** | Same year, or the answer is earlier or later | Same |
| **Genre** | The genres they share, or "No shared genre" | Same |
| **People** | Shared director, creator or top-ten cast, by name, or "No one in common" | Shared developer or publisher, by name, or "Different makers" |

- Earlier guesses stay on screen with their clues.
- Meaning is never carried by colour alone.
- New clues are announced to screen readers.
- If a title's details cannot be loaded, the try is not used and the player is asked to guess again.
- If one fact is missing, that line says "Unknown" instead of claiming there is no match.

The comparison is a pure function, `compareGuess(guess, answer)`, covered by tests.

**What counts as right.** The catalogue id must match. A remake with the same name is a wrong guess and gets clues. A special edition of a game counts as its main game.

## 4. After the round

- The full still, the title and "Got it in 3" or "The answer was…".
- A link to the title page, plus **Add to watchlist** (**Wishlist** for games) and **Log it**. Guests get the existing account dialog.
- **Share**, which copies:

```text
Sense Close-up 12 · 3/5
○○●
<link to the Close-up page>
```

`○` is a wrong guess or a skip, and `●` is the right one. A loss reads `X/5` with five `○`. The shared text never includes the title, medium or guesses.

## 5. Fairness

- The server checks every guess and counts the tries. Reloading the page resumes the round.
- The page gets the next view's position only after a guess or skip is recorded, and the answer only when the round ends.
- The still comes through a Sense address with a random name. A TMDb or IGDB image address would let anyone look up the title.
- The browser receives the whole still and zooms in on it, so someone using developer tools can see it early. This is accepted for the trial; see Image rights under Risks.
- The player's browser sends its local date. The server accepts it only if it is that date somewhere in the world right now.
- If midnight passes mid-round, the open round can be finished until its date has ended everywhere. A reload after midnight opens the new puzzle.
- Guessing is rate-limited.

Someone determined can still cheat, for example by playing again as a guest. That is acceptable because nothing is won.

## 6. Step 1: the trial

**Page.** `/close-up`, marked noindex and linked from nowhere in Sense. Anyone with the link can play.

**Testers.** Each of the 10 gets a personal link with a random code. The page remembers the code, then removes it from the address bar so it is not shared by accident. Anyone else gets a random id in their browser and is counted separately. Sense stores no tester names; the person running the trial keeps the list of who has which code.

**Puzzles.** Five, on consecutive days: film, show, film, game, film. This is a sample, not the weekly mix. They live in a server-only file with the date, medium, catalogue id, still, focus point, widths and descriptions.

**Choosing the stills.** A local script makes a page of large stills for a title. Clicking a still shows its five views and the focus point to copy into the puzzle file. Nothing is cropped, uploaded or stored.

**Saved rounds.** Upstash Redis, which Sense already uses, with one record per player per puzzle kept for 30 days. The trial therefore needs no database migration. If Redis is unavailable, the page says the game is unavailable rather than losing progress silently.

**API.**

| Route | Does |
|---|---|
| `GET /api/close-up/today` | Returns the player's round: medium, views so far, guesses, clues |
| `POST /api/close-up/guess` | Records a guess or skip, returns the new round state |
| `GET /api/close-up/still/:key` | Passes the unchanged still through under a random name |

Search uses the existing film, show and game search routes, limited to the day's medium.

**What we measure.** For each day: how many of the 10 played, finished and won, and the average tries. A local script prints the counts. Sharing is not measured.

**Running it.** One message on day one with the link and "there is a new one every day until day five". No reminders. On day six, ask each person two questions: what was fun, and what was annoying.

## 7. Step 2: the full version

Built only if the trial passes. It gets its own plan, adjusted to what testers said.

**Staff queue.** A Close-up tab in the staff panel suggests popular titles with large, textless stills. A staff member picks the still, sets the focus point and widths on a preview, writes the descriptions and gives it a date. The views are cut in the staff member's browser and uploaded, because the server has no image library. The tab warns when fewer than seven days are ready.

**No puzzle ready.** Sense replays the oldest puzzle of any medium, at least 60 days old where possible, under the new day's number.

**Storage.** Two tables:

| Table | Holds |
|---|---|
| `close_up_puzzle` | Date (unique), number, medium, catalogue id, views, descriptions, who approved it |
| `close_up_play` | Puzzle, player, guesses, result, finish time. Unique per puzzle and player |

Rounds in progress stay in Redis. Only finished rounds by signed-in people are written to the database.

**People you follow.** After finishing, a signed-in player sees how the people they follow did: name and tries, never their guesses. Private profiles and blocks are respected. A setting turns off showing your own results. The copy says "people you follow", not "friends".

**History.** "5 of 7 this week" and a simple spread of results, visible only to the player. A guest's rounds do not move to an account created later.

**Home.** A Close-up card joins **Your week** and **From your circle** for signed-in people, and stands alone for guests. This changes the "exactly two cards" decision in the Today on Sense spec. After playing, the card shows the result.

**Public page.** Remove noindex, then add the sitemap entry, the `apps/web/og-images.json` entry and a saved share image. The share image never shows the current puzzle.

**Account data.** Plays are included in the data export and deleted with the account.

## Risks

| Risk | Response |
|---|---|
| **Image rights.** TMDb's terms (read 2026-12-18) forbid making derivatives of its images, caching for over 6 months, and commercial use without a written agreement. IGDB allows local storage and asks commercial products for a partnership | The trial makes no cropped copies. Get written answers from both before inviting anyone outside the team. The end screen credits the source. The full version's stored crops in section 7 depend on TMDb's answer |
| **Too hard or too easy** | Trial tries per day show this. Widths can change per puzzle |
| **People who do not play games skip Saturday** | Compare the game day with the others in the trial, remembering it is only one day |
| **Ten people is a small sample** | Treat the result as a go or no-go signal, not a retention figure |
| **Staff time** | Expect regular curation work. Measure the time taken to make the trial's five puzzles |

## Testing

- **Unit:** clue comparison, including missing facts; the local date check at both ends of the world; share text for a win and a loss; view width rules.
- **API:** tries cannot exceed five; a repeated guess costs nothing; the answer, the still's source address and later view positions are absent from every response before the round ends; a reload resumes; two guesses sent at once use the right number of tries.
- **In the browser:** a full win and a full loss, by mouse and by keyboard alone; phone width; reduced motion.
