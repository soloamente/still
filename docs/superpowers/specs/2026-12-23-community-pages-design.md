# Community pages

**Date:** 2026-12-23
**Status:** Built on `feat/auth-forms-a11y`, not committed
**Where:** `/home?browse=community` (Ranks, Lists, Reviews, Activity)

The four tabs used the same narrow column of small rows, so films looked like table entries and every tab looked like the last one. Each tab now has the layout its content needs, and the artwork leads.

## Header

One row from `xl`: the tab's own control on the left, the four tabs in the middle, Week · Month · Year · All time on the right. Below `xl` the controls sit in a second row under the tabs. On phones the period and the rank kind are selects that open from their own field.

| Tab | Left control |
| --- | --- |
| Ranks | Films · Shows · Episodes · Reviews |
| Lists | none |
| Reviews | Latest · Top rated |
| Activity (signed in) | Following · Discover |

Lists is still the default tab.

## Ranks

The first three people get a panel with the posters behind their count, their portrait and the count itself. The count opens the ledger. A panel needs a count above zero: in a quiet week there may be one panel or none, and everyone else is in the list below. A sentence under the panels tells the viewer where they stand and how far the next person is.

No medals, crowns or place colours. Portrait frames still mean the plan.

Film, show and episode boards load one at a time in the browser and stay cached for 60 seconds. Hovering another kind loads it early.

## Lists

A three-column wall using the same list tile as `/lists`, with the curator, title count and likes under it.

## Reviews

The first review opens wide with the film's still. The rest form a wall. The card takes a tint from the poster. The score sits by the title, and the heart likes the review without opening it. Spoiler masking covers the text and the voice note.

## Activity

A timeline by day in the viewer's time zone. Everything one person logged in a day is one tile of posters. A log is left out when the same person reviewed that title on the same day, unless they wrote a note on it. Text an importer puts in the note field ("Imported from Letterboxd (…)") is never shown.

Discover takes at most 10 logs per person, because one import can add hundreds at once.

## Empty and failed

An empty tab offers "See all time" when a shorter period is selected. A failed request says so and offers another try. It used to look empty, which is how the Following bug below stayed hidden.

## Data and privacy

- Feeds select only the title columns they draw (`community-listing-columns.ts`). Discover for all time went from 2.97 MB to about 95 KB, and recent reviews from 3.06 MB to about 24 KB, measured before the like and portrait-frame fields were added.
- Following with All time returned a 500: the rating-disagreement lookup loaded whole film rows and passed Neon's 64 MB response limit. It now reads only the columns it uses.
- Following showed private lists of the people you follow. It now shows public lists and your own.
- `communityAuthorWhere` keeps private, banned and handle-less authors out of Discover, recent reviews and the Lists tab. A private author still sees their own.

## Open

- Frame rate was not measured. The browser pane was hidden and drew one frame a second.
- `/api/lists/popular` and the lists sitemap do not check for private profiles yet.
