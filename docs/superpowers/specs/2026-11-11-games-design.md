# Sense — Games

**Status:** Draft for human review (brainstorm locked 2026-11-11)
**Date:** 2026-11-11
**Topic:** Games become a real catalogue with their own page, a game detail page, logs, a wishlist, game lists, search, and a diary view.

## Summary

Sense already catalogues films and shows from TMDb. Games are still a landing-page promise. This design adds games as a third medium.

The catalogue identity is an IGDB game. Steam fills in the price, the patron’s own review, PC requirements, DLC, and the achievement list when that game has a Steam edition. Reading stays on Sense. There is no buy button and no link out to a store.

**Games** is its own page, `/games`. The header pill sits between **Movies** and **Community** and opens that page. It does not turn the Home lobby into a games grid.

## Locked decisions

| Topic | Decision |
|-------|----------|
| Catalogue | IGDB is the game. Steam data hangs off the Steam app id when one exists |
| Coverage | PC, PlayStation, Xbox, Nintendo, and every other platform IGDB lists. All is the unfiltered grid |
| Home | Movies and Community keep switching `/home`. Games navigates to `/games` |
| Header order | **Movies · Games · Community** |
| Game page | Hero for the log and wishlist. Tabs **About · Where to play · Community · Details** |
| Score | Same stored tenths as a film log (0–100 in the database, shown as 0–10) |
| Log | One per patron per game, updated in place. Status, hours, platform, date, visibility |
| Status | **Playing · Finished · Dropped** |
| Wishlist | Games only. Lives on **Saved**, not in the film watchlist table |
| Saved | One account page. Pills **Watchlist · Wishlist · Quotes** |
| Lists | A list is movies or games, chosen at creation and then fixed |
| Reviews | Written on Sense. A patron may also publish their own Steam review. Several reviews per patron per game |
| Steam reviews of others | Not shown |
| Steam write-back | Not possible. Sync copies Steam onto Sense only |
| Search | Games join the existing dialog. A **Games** pill filters to games |
| Diary | A **Games** view. Venue chips are replaced by status chips |
| Accounts | Browse and public pages work signed out. Log, wishlist, review, and lists ask for an account |

## Problem

Patrons can log films and shows, and the landing page already promises games on the same profile. There is no game record, no game page, and nowhere to put a game log, a want-to-play list, or a game list.

## Goals / non-goals

**Goals**

- Browse games on `/games` and open a game page.
- Log a game with a score, hours, platform, and status.
- Keep a wishlist of games to play.
- Write reviews on Sense, and optionally publish the patron’s own Steam review.
- Put games in game lists.
- Find games from search.
- See game logs in the diary.

**Non-goals**

- A Games shelf on a profile.
- Community ranks for games.
- Importing a Steam library.
- Showing which achievements this patron has unlocked.
- Music.
- A Today pick or a taste rail on `/games`.
- More than one log per patron per game.
- The automatic Favorites list accepting games. Games are added to lists by hand.
- Buying a game, or sending a patron to a store to read about it.
- Writing a Sense review back onto Steam.
- Separate pages for editions and bundles. DLC is a list of names on **Details**.

## Navigation

The sticky header pill is **Movies · Games · Community**.

**Movies** opens the film and series lobby on `/home`. **Community** opens the community lobby on `/home`. **Games** is a link to `/games`. On `/games` the Games segment is selected, and the page keeps the same sticky header.

`/games` and `/games/[id]` can be read without a session. Logging, the wishlist, a review, and adding to a list open the existing guest account dialog.

## Games catalogue

`/games` is a poster grid in the same lobby card family as the Movies catalogue. The cover and title use the catalogue poster. There is no Watch tonight row and no taste rail.

The left pills are **Popular · Latest · Upcoming**.

- **Popular** orders by IGDB popularity, highest first.
- **Latest** is games whose release date is already past, newest first. Unreleased games stay out.
- **Upcoming** is games whose release date is still ahead, soonest first.

The right pills are **All · PC · PlayStation · Xbox · Nintendo**. **All** is the default. The groups follow IGDB’s platform families: PC is Windows, Mac, and Linux; PlayStation, Xbox, and Nintendo include every generation in that family. A game appears under every group it belongs to. Platforms outside those four, including mobile, stay in **All** and on the game page. On a narrow screen the platform pills move into the filters popover.

A title with an ESRB Adults Only rating follows the existing catalogue adult-content preference. Other ratings, including PEGI 18 and ESRB Mature, stay visible.

The grid is read from the local game table. A sync refreshes Popular, Latest, and Upcoming. Opening a game caches that IGDB id when the row is missing or older than 7 days. List and grid queries select the columns they show. They do not load the side payload.

## Game page

`/games/[id]` uses the IGDB id. The hero shows the cover, the title, and the patron’s log controls: score, hours, platform, status, and date. The date defaults to today. Visibility uses the film log choices: public, followers, friends, or private. The wishlist control sits in the hero.

The platform on the log is one of the platforms this game was released on.

Hours are the patron’s number, stored in hours to one decimal place. When Steam is connected and Steam reports playtime for this app, the field starts at that playtime converted from minutes. Changing it does not change review sync.

Tabs:

### About

Description, developer, publisher, platforms, and release date. How long to beat shows up to three hour counts from IGDB, labeled **Main story**, **Main and extras**, and **Completionist**. A missing count is omitted. Screenshots and one trailer use the same stills rail as a film. Screenshots come from IGDB. The trailer comes from Steam when the game has one, otherwise from IGDB.

### Where to play

Platforms and store names. When a Steam app id exists, the current price and discount are shown for the patron’s watch region. The price cache is refreshed when it is older than 1 hour. With no watch region, the line asks them to set one. A store Sense cannot price is a name only. There is no buy button and no outbound link.

### Community

Sense reviews for this game, and the community score. The score is the average of public logs, one score per patron. Private logs are excluded.

### Details

PC requirements, the DLC names, and the achievement list. Each achievement shows its name, description, and icon. This is the game’s set, not the patron’s unlocks. Rows Sense does not have are omitted. A game with no Steam edition omits the Steam-only rows. Requirements, DLC, and achievements refresh with the 7-day game cache.

## Reviews and Steam

A patron connects Steam from preferences through Steam’s sign-in. Sense stores the Steam id. It does not store a Steam password or a Steam session.

Show and film reviews stay as they are. A game review sets `gameId` and leaves `movieId` empty. A row does not have both. One patron may have several reviews on the same game. Other people’s Steam reviews are not fetched.

Publishing the patron’s own Steam review is off until they turn on `preferences.steam.publishReviewOnLog`. When that preference is on, logging a game publishes their Steam review for that app if they have one. They can also publish it from the game page. The same Steam recommendation id is stored once.

A linked review records the Steam recommendation id and a sync flag. Sync starts on. While it is on, a later Steam edit replaces the Sense text. The patron can turn sync off. Editing the text on Sense turns sync off, and the Sense wording stays. A review written only on Sense has no Steam id and is never sent to Steam.

If they opted in and Steam has no review, the log is kept and no review is created. If Steam cannot be reached, the log is kept, no review is added, and a short note says the Steam review was not brought over. They can try again from the game. If a synced review disappears on Steam, sync turns off and the Sense copy stays.

## Logging and diary

A game log is a diary log with `gameId` set and no film or show id. Status, hours, and platform are stored on that log. Score, date, visibility, and note use the existing log fields. Watch venue stays empty.

One non-removed log per patron per game. Removing the log frees the game, so it can be logged or wishlisted again. Logging deletes the wishlist row for that pair. If both writes race, the log wins.

Quick Log opens from the game hero. The diary gains a **Games** view beside Films and Shows. Each game is one poster. The caption shows the score, the status, and the hours. **Playing · Finished · Dropped** replace the theater and at-home chips and filter that grid. A poster opens the game page.

## Saved

`/saved` is account-only. The left pills are **Watchlist · Wishlist · Quotes**, in the same sliding pill as Home.

- **Watchlist** is the existing film and show watchlist. **Movies · TV** on the right filters the grid. Watch tonight, continue watching, and the streaming filters stay on this pill.
- **Wishlist** is games the patron wants to play. It has no movie or TV pills.
- **Quotes** is the existing saved quotes. **All · Films · Shows** stays on the right. **Saved · Submitted** stays available.

`/watchlist` opens Saved on Watchlist and keeps the current watchlist query. `/quotes` opens Saved on Quotes and keeps the current quotes query, including submitted status. The watchlist shortcut opens Watchlist. The quotes shortcut opens Quotes.

The wishlist is its own table, one row per patron per game. It is not a row in the film watchlist.

## Lists

A list has a kind, `movies` or `games`, set when it is created and not changed. Existing lists are `movies`. A movies list holds films and shows only. A games list holds games only. The lists lobby gains a **Movies · Games** switch. The default is **Movies**.

Add to list on a game offers game lists. Add to list on a film or show offers movie lists. The game page shows public game lists that include it, the same way a film page shows its lists.

## Search

The existing search dialog returns films, shows, games, people, and lists until a media pill is set. **Games** sits with **Films** and **TV**. With that pill set, results are games only.

A game result shows the cover and title and opens `/games/[id]`. A game list appears with the other lists and is marked as a games list. An empty search on `/games` suggests games. An empty search anywhere else stays the usual mix. Search reads the local game table.

## Data model

### `game`

Keyed by IGDB id, the way a film is keyed by TMDb id. Columns the grids and hero read: title, year, summary, cover, release date, popularity, platforms, developer, publisher, Steam app id, adults-only flag, last synced time. Screenshots, videos, time to beat, requirements, DLC, and achievements live in a side payload that grid queries do not select.

### `log`

Gains `gameId`. Exactly one of film, show, or game is set. Partial unique index on patron plus game where the log is not removed. Game columns: status (`playing`, `finished`, `dropped`), hours (one decimal place, patron-entered), platform (text, one of the game’s platforms).

### `game_wishlist`

Patron id, game id, added time. Unique on patron plus game. Deleted when that patron logs that game.

### `list`

Gains `kind`: `movies` or `games`. Existing rows are `movies`.

### `list_item`

Gains `gameId`. Exactly one of film, show, or game. A movies list rejects a game item. A games list rejects a film or show item.

### `review`

`movieId` becomes nullable so a game review can omit it. Gains `gameId`. A game review has `gameId` and no `movieId`. A film review keeps `movieId` and has no `gameId`. Show reviews are not migrated. Gains nullable `steamRecommendationId` and `steamSync` (boolean). Ordinary reviews leave `steamSync` false. Publishing from Steam sets it true. Unique on `steamRecommendationId` when it is set. Several reviews per patron per game remain allowed.

### `patron_steam_connection`

Patron id, Steam id, connected time. One row per patron.

### Preference

`preferences.steam.publishReviewOnLog`, boolean, default false.

## Failure behavior

A game id that is not in IGDB is a not-found page. Sense does not invent a title.

If the catalogue cannot load, the grid shows a calm retry. If Steam is down, About and Community still render. Price, requirements, DLC, and achievements are left out until the next successful refresh.

A cross-kind list add is rejected. Signed-out patrons can browse and read public pages. The guest account dialog covers logging, the wishlist, reviews, and lists.

## Testing

Tests use fixtures. They do not call IGDB or Steam.

- A patron has one current game log. Logging removes the wishlist row.
- A games list rejects a film. A movies list rejects a game.
- A Steam review is published only when the preference is on.
- The same Steam recommendation id is not inserted twice.
- Editing the Sense text clears `steamSync`.
- When the Steam publish fails, the log exists and no review was inserted.
- The community score averages public game logs only, one per patron.
- Search with the Games pill returns games only.
- `/games` is its own route. Selecting Games does not set a Home browse mode.

## Attribution

IGDB requires its attribution on pages that show IGDB data. The games grid and the game page include that line. Steam’s name is used on the Steam price, the Steam review, and the Steam connection control so the block is not presented as Sense’s own store data.
