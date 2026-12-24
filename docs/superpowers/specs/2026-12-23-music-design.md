# Sense: Music

**Status:** Building. Log unit and database confirmed by the user on 2026-12-23.
**Date:** 2026-12-23
**Topic:** Music becomes a real catalogue with albums, songs and artists, logs, a save list, and connections to streaming services.

## Decisions

| Topic | Decision |
|-------|----------|
| Log unit | Albums **and** songs. Each has its own score and diary entry (user's choice) |
| Album identity | MusicBrainz release group id: the album, not one pressing of it |
| Song identity | MusicBrainz recording id |
| Popularity, new releases | ListenBrainz listen counts |
| Covers | Cover Art Archive, served through our own cached route because the archive takes about 2 seconds per image |
| Previews | Apple's 30-second clips, streamed from Apple, always next to a link to Apple Music. Never stored |
| Storage | Own tables. The shared `log` table is not touched |
| Database | Additive migration `0062_music` on Neon (user's choice) |

### Why these sources

MusicBrainz core data and ListenBrainz data are CC0, so a paid product may use them. Deezer's and Last.fm's terms limit free API use to non-commercial projects. Spotify limits new apps to 5 users and forbids using its data to build profiles or listening statistics, so it cannot be the catalogue.

### Why music has its own log table

Production code already running treats a `log` row with no `gameId` as a film or show. A music row there would appear as a blank film on the live site before the new code is deployed. A separate `music_log` cannot break it. The cost: music is not in Community, badges, streaks, ranks or lists until each of those is taught to read it.

## Pages

- **`/music`**: what you're playing now, **In rotation**, then a wall of square covers. Left pills **Popular · New · Upcoming · All-time**. Genres on the right.
- **`/music/albums/[id]`**: sleeve and record in the hero, then **Album · Community**. **Album** has the tracks on the left, where to listen and the details on the right, and more by the artist below. A song page is built the same way, with the rest of its album as the track list.
- **`/music/songs/[id]`**: one song, its album, its score.
- **`/music/artists/[id]`**: latest release, top songs, concerts, then albums, singles and EPs, videos, live albums, compilations, and records they appear on.
- **Diary → Music** is the one place for a person's music: what they logged plus what their services synced. There is no separate library page. An album that is both logged and synced shows once, as the log. Three views, remembered on the device: **Covers · Wall · List**. It is one library, whatever service a song came from, and everything in it counts as heard. The chips under the views are **All · In rotation · Favorites · Dropped** for albums and **All · In rotation · Favorites** for songs. Only its owner sees synced music.

Browsing works signed out. Logging, saving and connecting ask for an account.

### The hero

The top of `/music` is a row of big CDs in 3D, straight on the page, with the album cover printed on each. Signed in, it shows albums picked for the person, best fit first, with a line that says why ("More from Frank Ocean, who you like"). Signed out, or before there is enough to go on, it shows popular albums, newest first. Swipe, drag, use the arrow keys or press a disc to move. Brand new releases were tried first, but most have no preview to play. When a preview plays, its disc spins and the whole page takes the cover's colour until playback stops. Moving to another disc while music plays switches to that album. Without WebGL the row shows flat discs instead.

Covers that move (Apple Music has some) are not included. Apple staff say on the developer forum that the video covers are not available to other apps: https://developer.apple.com/forums/thread/696843. The spinning disc is our own animation.

## Logging

One current log per person per album, and per song. Same score storage as films (tenths, shown 0 to 10).

- An album can be marked **Dropped** (stored as `shelved`): stopped before the end. It is the only status left to pick. A song has none.
- **In rotation** is worked out from plays (`music-plays.ts`). An album needs 5 song plays in 7 days or 10 in 30, across at least two songs. A song needs 3 in 7 days or 6 in 30. When two services report the same music, the higher count is used, never the sum. Last.fm and ListenBrainz send dated plays. Cider sends none, so Sense notes what it plays while a Sense tab is open. Apple Music gives no dates, and Spotify's rules forbid counting its plays, so neither is included.
- Format, optional: **Streaming · Vinyl · CD · Cassette · Live**.
- Favourite heart, date, note, visibility. A public note appears in the album's Community tab.
- Logging an album removes it from **Listen later**.

The community score is the average of public logs, one per person. Private, banned and hidden accounts are excluded.

## Connections

| Service | Sign-in | Library | Recent plays | Playing now | Needs |
|---------|---------|---------|--------------|-------------|-------|
| Spotify | OAuth | Saved albums | Yes | Yes | App keys; 5 users until Spotify approves more |
| Apple Music | MusicKit | Library albums | Yes, without times | Not offered by Apple | Paid Apple Developer key |
| Last.fm | Web sign-in | Most played albums | Yes | Yes | API key and Last.fm's consent for a commercial product |
| ListenBrainz | Access token, checked once and not stored | Most played albums | Yes | Yes | Nothing |

- A service whose keys are missing is shown as not available yet, not hidden and not broken.
- Tokens are encrypted with AES-256-GCM before they are stored. They never reach the browser or the logs.
- Disconnecting deletes the tokens, the imported library and the imported plays.
- A connection never creates a log. The person decides what goes in the diary.
- **Show what I'm playing** is a switch per service. Others see it under the same rules as Discord activity: online status visibility, private profiles and appearing offline all apply.
- Imported plays are not used for recommendations or taste matching. The hero picks do use library albums and favorite songs from Cider, Apple Music, Last.fm and ListenBrainz. Spotify data is never used, because its rules do not allow it.

## Failure behaviour

- MusicBrainz often answers 503. Calls go through one queue, one per second, with up to four tries.
- If the track list cannot load, the album page still shows the cover, title and artist, and offers **Try again**.
- An expired service session says so and offers **Reconnect**. What was already imported stays.

## Not in this version

Music in Community, ranks, lists, badges, streaks and Wrapped. Likes and comments on album notes. TIDAL, Deezer, YouTube Music and Amazon Music: Deezer has paused new apps, and YouTube Music has no public API.

## Spotify access, checked 2026-12-23

- New apps are on the **Personal** tier: non-commercial, the owner (who needs Premium) plus five people added by hand. Sense sells plans, so a public launch needs the **Business** tier: a registered business, verification and approval. https://developer.spotify.com/personal/documentation/web-api/concepts/access-tiers
- A sign-in lasts 180 days, then the person connects again. A refresh token that Spotify replaces stops working, so refreshes are shared (`refreshOnce`).
- A 429 pauses every Spotify read for the time in `Retry-After`. Nothing retries by itself.
- A library copy older than a day is read again when the diary's Music view opens.

## Cider and the listening disc

- The song playing on a connected service is a CD of its own in the hero, with Listening now or Paused. After the music stops the disc stays, paused, until the page closes.
- When the song changes its CD rolls out on the left and the next one rolls in from the right, with the title moving the same way. Reduced motion swaps them in place.
- Every caption keeps room for the Listening now line once a song has a disc, so the catalogue below never moves.
- Only Spotify and Cider report pausing. Last.fm and ListenBrainz only say when something plays.
- Spotify's covers may not be cut into a circle. Its disc is printed with the archive's picture of the same album. Without one the disc stays bare and Spotify's cover shows whole above the title.
- Cider's API is on the person's own computer (`127.0.0.1:10767/api/v2`, docs at taproom.cider.sh/docs/api), so the browser reads it, every 2 seconds while the tab is visible. Sense asks for the `playback`, `queue` and `library` permissions. Pause, play and next work from the hero.
- Cider syncs by itself, at most every 6 hours while Sense is open: up to 3,000 albums, and up to 40,000 songs sent in parts of 4,000, with which of them are favorites, in `music_library_song`. They have no dates, so they come after everything dated in the diary's **Songs**. Favorites come from Apple's love ratings through Cider's read-only passthrough; if those can't be read, the last known ones stay.
- Cider can only change the heart of the song that is playing. The heart on the listening disc sets it, and so does a heart given in Sense when that song is playing in Cider.
- What Cider plays shows only to the person, not on their profile: the server never sees it.

## Hero picks

`GET /api/music/for-you` (`music-for-you.ts`, scoring in `music-taste.ts`). Scores, hearts, status, Listen later, library albums and favorite songs each add to or take from an artist and their genres. Songs count half as much as albums, and a score under 6 counts against. Rare genres say more than common ones. Albums come from the popular, all-time and new lists, plus more by the four most liked artists. Anything already logged, saved or in the library is left out. No artist gets more than two places, and a third of the row is for artists the person has not rated. The order changes once a day.

## Playing music

- Without Cider, play starts the 30-second preview. With Cider connected and open, it plays the full song there. If Cider is closed or does not have the song, the preview plays and a toast says so.
- An album played from its first track goes to Cider whole. From any other track, Sense plays that song and adds the rest to the end of Cider's queue, first to last (`queue/add-later`). It then reads the queue back and moves the songs to right after the one that plays, because autoplay or an older queue can sit in between (`planCiderMoves`). This needs the `queue` permission. Older connections are asked for it once.
- **Next** and **Previous** go to the exact song in Sense's queue, not to whatever Cider would play. A song Sense doesn't know has to show up three times in a row before it replaces the queue, and Cider has to be silent five times before the player closes.
- The player lies under the page: the page ends in round lower corners above a tray in the page's colour, or the cover's where the page has none, with the disc, previous, play, next, a time bar and, with Cider, **Log song** and a heart. It mixes that colour into the theme's own, in light themes too. The page blurs slightly just above it, and hardly at all when it is closed. A song started in Cider itself opens the player too, from `/music`, so the hero has no playback buttons. Its handle drags between three sizes; a tap or the arrow keys work too. **Closed** leaves only the handle, on a soft fade over the page (plus the iTunes credit for a preview), and the music goes on. **Full** shows **Up next**.
- **Up next** starts at the song that plays. Pressing a row plays it. Pulling a row right, or its X, removes it, with a toast to undo; the song that plays can go only when another follows. With Cider the same change is made in Cider's own queue (`queue/jump`, `queue/items`, `queue/move`), found by reading that queue first.
- The page takes the colour of the preview, or of the song playing on a connected service.
- A song favorited on a connected service shows a filled heart on album and song pages too, matched by name, for its owner only. Taking it off clears the synced copy and never makes a log.
- **Log song** puts the song playing on a connected service in the diary with one press. After that the same button opens its log, for a score or a note. It is in the hero, the player bar (with Cider), an empty search and the Log sheet on phones. The song is matched with ListenBrainz's own lookup first (about 0.2 s), then by its album, then by search; a remix or live take never matches the studio version.

## Artist pages

- **Photo, banner and text** (`music-artist-about.ts`): MusicBrainz links the artist to Wikidata, which gives a photo and, for some, a wide stage photo on Wikimedia Commons, plus the opening of the English Wikipedia article. Authors, licences and links are at the foot of the page, together with the logo's, as the licences ask. Album pages credit their logo in the same place. Without a banner the photo is used out of focus; without a photo, three covers. The page takes its colour from the banner, then the photo, then a cover.
- **The name as a logo or signature** (`music-wordmark.tsx`, `lib/music/wordmark.ts`): Wikidata has a logo for about 2,600 artists, a signature for about 6,000 people and a logo for about 1,000 albums. One-colour marks take the page's text colour, and marks in several colours stay as they are. The plain name stays when the picture has its own background, can't be read on the theme, or takes over two seconds. Album logos come from one list, read once a week (`music-album-logos.ts`).
- **Services** (`artist-service-links.tsx`): a row of logos for Spotify, Apple Music, YouTube Music, TIDAL, Deezer and Last.fm. Each opens the artist's own page when MusicBrainz knows it, else a search. Bandcamp and SoundCloud show only when the artist has a page there.
- **In your library**: the viewer's own synced songs by the artist, favorites first.
- **Top songs** (`music-top-songs.ts`): ten songs by ListenBrainz plays, one row per song whatever its version, in the album page's rows. Plays replace the length. ListenBrainz only ranks a whole artist for clients with a token (`LISTENBRAINZ_TOKEN`, optional). Without one, the songs come from the artist's six most played albums and EPs, so a hit that was only a single can be missing.
- **Concerts** (`music-events.ts`): upcoming dates from MusicBrainz, in the person's country when there are any, else in all countries, with a choice of country. The country comes from the venue's coordinates (`@rapideditor/country-coder`). MusicBrainz lists only some concerts, so a link to Songkick stands beside them. Ticketmaster has far more, but needs a key and limits commercial use.

Wikimedia answers 429 to bursts, so its requests are spaced and the page waits 2.5 seconds at most before it is sent without them.

### Releases and videos

- `GET /api/music/artists/:id/catalogue` (`music-artist-catalogue.ts`) joins MusicBrainz with Apple's free catalogue. MusicBrainz alone misses a lot: it knows 7 releases by KID FRESINO and Apple has 36.
- A release both know keeps its Sense page. One that only Apple has is stored under Apple's number (`apple-123`, `music-apple-releases.ts`) when it is opened, songs included, so it has a page, previews, logs and Listen later like the rest. If MusicBrainz adds it later, the shelves switch to that page and logs stay on the old one.
- Videos are Apple's 30-second clips, with a link to the whole video, in a row like Continue watching (`PictureRail` with `cardBleed`: full width, and faded by a mask so it fits any page colour).
- Partial answers are shown but not cached.

### Albums and songs in search

- Search answers in two steps (`GET /api/music/search`, `stage=first`, then the whole). The first joins Apple's catalogue, ListenBrainz's song search and what Sense has stored, and waits at most 2.5 seconds for any of them. MusicBrainz, which allows one request a second and is often busy, then adds more below; nothing already shown moves.
- Apple's own search skips many songs, but an artist's list is whole. When the typed words name an artist ("gone by hakushi hasegawa"), Sense looks through that list too (`music-apple-search.ts`).
- Every typed word must be in the title, artist or album. Joining words (by, and, feat) don't count, and a wrong letter is forgiven when nothing matches exactly (`music-names.ts`).
- Apple's results take their MusicBrainz id where there is one, and an `apple-123` album is checked once more when it is first opened, so the same album isn't logged twice. The page then moves to the id it is kept by.
- Apple allows about 20 requests a minute for all of Sense. Search uses at most 12 of them; past that, the other sources answer alone.
- Songs show the best match large, on its cover's colour, and the rest as rows with album and length. The cover plays the song; the row opens it (`search-dialog-songs.tsx`).
- Rating the song that is playing uses the same lookup, so songs only Apple has can be logged.

### Artists in search

- Artists are in search under **People**, not **Music** (Albums · Songs). Each has a photo from Wikidata, a genre and a country. Before anything is typed, the tab opens with a row of artists popular this month.
- The large card goes to an artist only when the name matches exactly and no actor has that name.

### Favorite artists

- **Favorite** and **Notify me** sit under the artist's name. Favoriting turns alerts on; turning alerts on also favorites the artist. Favorites are listed in Diary → Music → **Artists** and stored in `music_artist_favorite` (migration 0064).
- An alert goes out when the artist puts out an album or EP. Singles, live albums, compilations and remixes send nothing, and neither does anything released on or before the day the artist was favorited.
- `music-artist-releases.ts` asks MusicBrainz about 25 artists at a time, over the last 30 days, because albums are often added there late. What a person was told is kept in `announced`, so nothing is sent twice.
- The realtime Worker's cron calls `POST /api/jobs/artist-releases` every 6 hours, next to episode night. Alerts start in production once the server and that Worker are deployed. Locally the job runs only with `bun run dev:jobs`.

## Genres, labels and the library

- Genres and labels open search on **Music** with a tag (`musicFacet`), and `GET /api/music/facet` lists up to 60 albums, most played first. Typing then looks through those albums. When MusicBrainz is busy and only a few are known, search says it couldn't load them.
- Songs and albums in a connected library carry one library icon, whatever the service, matched by name and for their owner only. In song rows it sits in the heart's place. A filled heart means both: in the library and favorited. The favorite button at the top of an album or song page is always a heart, empty until favorited, and its hint says when the title is in the library. Spotify's rules ask for its own mark and link beside its data, so its music keeps them.
- A logged song or album counts as in the library even when no service has it. A dropped album doesn't.
- A song or album already in the library offers **Rate** instead of asking to be logged again.
