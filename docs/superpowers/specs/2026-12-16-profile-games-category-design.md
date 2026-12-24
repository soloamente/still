# Profile Games category

Date: 2026-12-16. Follows up "a profile Games shelf" in `2026-11-11-games-design.md` (listed there as later work).

## Problem

A profile shows only films and TV. Games are a first-class medium (logs, reviews, game lists, Wishlist), but a visitor cannot see what a patron plays.

## Decision

A category switcher in `ProfileTopBar`, beside the display name: **Movies & TV · Games**. It is a `SegmentedPillToolbar`, the same track and sliding pill as the `/home` chips.

- **Movies & TV** is today's profile, unchanged: filmography, Favorites, Reviews and Lists, with the order and venue chips.
- **Games** swaps the lobby body below the profile header for the patron's games:
  - **Library** (the tab is not called Games, which would repeat the category): one poster per game log (one log per patron per game). The scrim shows the 0–10 score (`patronLogPosterCaption`) and a second line with status, hours and platform. Order chips on the left (**Latest · Earliest · By title**), status chips on the right (**All · Playing · Finished · Dropped**; the pill ignores a tap on the active chip, so **All** is its own chip), same layout as `ProfileLobbyChrome`. On Reviews, Lists and Wishlist both rails stay in place, disabled, so the tab pill keeps its column.
  - **Reviews**: the patron's game reviews (same `ProfileReviewTile`, with the game cover).
  - **Lists**: the patron's public game lists (`kind = games`).
  - **Wishlist**: only on your own profile. `game_wishlist` has no visibility setting yet, so visitors never see it. When a privacy setting for the Wishlist ships, show it to visitors who pass it.
- The profile header (banner, portrait, stats, showcase) stays the same in both categories.

## URL

- `?category=games` selects Games. No `category` means Movies & TV.
- Games keeps its own params so the Movies & TV state is not lost when switching: `gamesTab` (`games` default, `reviews`, `lists`, `wishlist`), `gameOrder` (`latest` default, `earliest`, `title`), `gameStatus` (`all` default, `playing`, `finished`, `dropped`).
- Category and the Games controls change the URL with `history.pushState`, so there is no server round trip, no reload and no scroll jump. Back and forward restore them. The Games data loads on the client.
- **Share** copies the current URL including the category.

## Privacy

- Private profile: the games endpoint returns 403 with the same payload as the filmography (the page already shows the private shell).
- Other viewers see only logs and reviews allowed by `contentVisibilityWhere` (the same rule as the filmography grid). The owner sees everything.
- Game lists on the profile are public lists only, like film lists today.

## Server

- `GET /api/profiles/:handle/games?order=&status=&page=&limit=` returns `{ results: [{ log: { id, watchedAt, rating, gameStatus, gameHours, gamePlatform }, game: { igdbId, title, coverUrl } }], total_pages, total_results }`.
- `GET /api/profiles/:handle/reviews?kind=game` returns game reviews with `game: { igdbId, title, coverUrl }`. Without `kind`, game reviews are left out, so the Movies & TV Reviews tab shows only film and TV reviews.
- The profile payload adds `gameCounts: { games, reviews }` and `gameLists` (public game lists). `lists` keeps film lists only.

## Top bar on narrow screens

Below `sm`, **Back** and **Share** become square icon-only pills (as on `MovieDetailTopBar`), so the display name and the switcher fit. The name still truncates with an ellipsis and keeps its `title` tooltip. The switcher never shrinks.

## Not in this change

Game ranks, a Steam library import, a showcase slot for games, and a Wishlist privacy setting.
