# Sense — Films and shows on one home

**Status:** Draft for human review (brainstorm locked 2026-11-05)
**Date:** 2026-11-05
**Topic:** `/home` Movies is the catalogue for films and series. The hero can suggest either. The middle card is series in progress.
**Related:**

- [`2026-09-23-today-on-sense-design.md`](./2026-09-23-today-on-sense-design.md)
- [`2026-09-24-tv-today-on-sense-design.md`](./2026-09-24-tv-today-on-sense-design.md)
- [`2026-10-04-today-pick-daily-diary-design.md`](./2026-10-04-today-pick-daily-diary-design.md)
- [`2026-05-29-home-browse-instant-navigation-design.md`](./2026-05-29-home-browse-instant-navigation-design.md)

## Summary

The top rail on `/home` is **Movies · Community**. Movies is one page for films and series. Signed in, that page is three rounded cards: Today's pick, **Continue watching**, and the catalogue. The hero has its own **Both · Films · Shows** control. The catalogue has its own **Films · Shows** pill. Those two controls do not follow each other.

This revises the Movies / TV Shows split in the 2026-09-24 TV Today spec. **Your week** and **From your circle** stay off this page. Community is unchanged.

## Locked decisions

| Topic | Decision |
|-------|----------|
| Top rail | **Movies · Community**. The TV Shows pill is gone |
| Page stack | Hero card, **Continue watching** card, catalogue card. 16px gap. 32px radius on these three |
| Catalogue pill | **Films · Shows**, first chip in the filter row. Default **Films** |
| Catalogue address | **Films** keeps the movie query. **Shows** keeps `browse=tv` and the series chips |
| Top pill while browsing series | **Movies** stays selected when `browse=tv` |
| Hero control | **Both · Films · Shows**, under the description, above **Watched** and **Not interested**. Default **Both** |
| Hero memory | The control is device-local and is not in the address. Each mode keeps its own calendar-day pick |
| Both pick | The higher taste score between the top film and the top series. A tie keeps the film |
| Under 10 logged shows | **Shows**, and a series winner inside **Both**, show a film plus the line “Series picks start after 10 logged shows.” |
| Watched | A film saves immediately. A series opens Quick Log. Actions follow the title on screen |
| Continue watching | Series marked watching or rewatching. Ignores both controls. Omitted when the list is empty or the load fails |
| Week and circle | Not rendered and not requested on this page |
| New releases | The new-releases row is removed from `/home` |
| Search | One results card. Hero and **Continue watching** return when search is cleared |
| Guests | Catalogue only. **Films · Shows** still switches the grid |
| Community | Unchanged. No hero control, no **Continue watching** card, no **Films · Shows** pill |
| Watchlist | Keeps its own **Or continue watching** row |

## Problem

Films and series are two browse modes, so a patron looking for both has to leave the page. The middle card on Movies was filled with new theatrical releases. That card is where series already in progress belong. The hero only suggests films, so a patron who also watches series never sees one there unless they switch browse modes.

## Goals / non-goals

**Goals**

- One Movies page covers films and series.
- The catalogue can show films or series without changing the hero.
- The hero can suggest a film, a series, or whichever ranks higher, without changing the catalogue.
- Series in progress sit in their own card between the hero and the catalogue.
- An old `browse=tv` link still opens the series grid.

**Non-goals**

- Mixing films and series in one poster wall.
- Putting the hero control in the address.
- A new recommendation route. **Both** compares the existing film pick pool with the existing series pick pool.
- Changing Community, the watchlist hero, diary, or title pages.
- Bringing **Your week** or **From your circle** back onto this page.
- Renaming the top **Movies** pill.

## Placement

```text
/home  (signed in, search off)
├── Movies
│   ├── Hero card          Both · Films · Shows
│   ├── Continue watching  omitted when empty
│   └── Catalogue card     Films · Shows, then that side's chips and grid
└── Community              unchanged
```

Guests, and signed-in patrons with nothing in progress, skip the cards that do not apply. The remaining cards keep the same gap. `browse=tv` uses this same stack. It does not return to the single TV lobby card.

**Films** uses the movie filter row: **Popular · Latest · Upcoming**, and **In theaters / At home** when Upcoming. **Shows** uses the series filter row: **Latest · Popular**, and **Ongoing · Completed · Upcoming**. Venue on series stays limited to Upcoming, as it is today. The anime-season chip stays on the series side when that filter is active.

**Films · Shows** is the first pill in the leading rail. It uses the same track as the other catalogue chips and stays on one line. On a narrow viewport it scrolls with that rail.

The hero control uses that same pill track. It sits under the description and above the action row. It stays on one line.

The hero, the middle card, and the catalogue stay separate rounded cards. The catalogue pill moves as soon as it is tapped. The grid catches up. **Continue watching** stays put during that load.

Switching **Both · Films · Shows** replaces the pick inside the same hero card. There is no slide to a second Today page.

## Hero

The card is still Today's pick: trailer or stills, title logo, rating when present, release and genre, then the short description.

The control is stored on this device in `localStorage` at `still:today-hero-media:v1` with the values `both`, `films`, and `shows`. Missing or unknown values resolve to `both`. Changing it does not change the address. A new visit keeps the last choice.

Picks stay on the existing session calendar-day pins. The day is the patron's timezone from the **Your week** device cookie, and UTC until that cookie exists.

| Mode | Pin | What it shows |
|------|-----|----------------|
| Films | `still:today-pick:v1` | Today's film pick |
| Shows | `still:today-pick:v1:tv` | Today's series pick, once 10 distinct shows are logged |
| Both | `still:today-pick:v1:both` | The winner below |

**Both** ranks the film pool and the series pool the same way Today's pick already does. It compares the top remaining film with the top remaining series and keeps the higher taste score. A tie keeps the film. That title stays until the date changes, **Pick another**, **Not interested**, or the patron logs it.

**Pick another** advances to the next remaining candidate in the active mode. In **Both**, the next candidate is the next highest title across both pools. **Not interested** forever-excludes that title and downranks similar titles in the pool it came from. A film dismissal stays on the film list. A series dismissal stays on the series list. Logging the title on screen advances every pin for today that holds that same title.

A film on screen keeps the instant **Watched** save, then the optional rating. A series on screen opens Quick Log with the show selected. **Not interested** stays available for both.

With fewer than 10 distinct logged shows, series candidates are left out. **Shows** reads the film pin and does not write that film into the series pin. **Both** stores its film winner on the **Both** pin. The hero shows one line: “Series picks start after 10 logged shows.” The selected control does not change. If the film pool is empty too, the hero uses the empty pick and hides that line. At 10 logged shows the line goes away and series candidates join.

Once the patron has 10 logged shows, a series pool with fewer than 6 titles uses the existing empty pick. **Both** then compares the film alone and does not show the series line. When the film pool is also empty, the hero uses that empty pick. The series line is shown only when a film was substituted because the patron is under 10 logged shows.

A failed hero load uses that same empty pick. The catalogue and **Continue watching** stay.

This page does not start the week or circle reads.

## Continue watching

The middle card reuses the current rail. The heading is **Continue watching**. Posters scroll in one row, the next episode sits under each title, a tap opens the show, and a fade covers the right edge.

The list is the signed-in watching and rewatching rows, up to the 12 the rail already asks for. It shows on Movies for both **Films** and **Shows**. Guests, Community, and catalogue search leave it out.

An empty list, or a failed load, leaves the card out. The hero sits on the catalogue. The failure is logged. The page does not show an error card in that slot.

The watchlist row titled **Or continue watching** stays on the watchlist.

## Catalogue address

**Films** is the movie address: `/home` with its `sort`, `venue`, and the rest of the movie query. `browse` is omitted.

**Shows** is the series address: `/home?browse=tv` with its `sort`, `run`, `venue`, and `animeSeason` when set.

Each side keeps the chips it already remembers. Moving to **Shows** and back to **Films** restores the film sort that was left behind. The same is true in the other direction.

`/home?browse=tv` opens this page with the top pill on **Movies** and the catalogue pill on **Shows**. Retired series catalogue paths keep redirecting to `browse=tv`, and those links land here the same way.

Community stays `browse=community`.

Catalogue search still replaces the three cards with one results card. The search belongs to whichever side is selected.

A failed catalogue load keeps the existing catalogue error. **Films · Shows** still switches, so the other side can load.

## Testing

- The top rail offers **Movies** and **Community** only. `browse=tv` still marks **Movies** active and marks **Shows** active in the catalogue.
- **Films** writes a movie address and shows the movie chips. **Shows** writes `browse=tv` and shows the series chips. Each side restores its own sort.
- The hero control writes `still:today-hero-media:v1` and leaves the address unchanged.
- **Films**, **Shows**, and **Both** restore three different day pins.
- **Both** with a higher series score and at least 10 logged shows pins the series. Under 10 logged shows it pins a film and shows the series line. A tie pins the film.
- A film pick saves **Watched** immediately. A series pick opens Quick Log.
- **Continue watching** is present for a signed-in patron with a watching row on both catalogue sides. It is absent for a guest, an empty list, a failed load, Community, and catalogue search.
- Week and circle requests are not started on this page. The new-releases heading is absent.
- Search clears the three cards. Clearing search brings back the cards that apply.
