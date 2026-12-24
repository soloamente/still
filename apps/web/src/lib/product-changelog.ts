/**
 * In-repo product changelog — patron-facing release notes for `/changelog` and
 * the What's New dialog "See full release" link.
 */

/** Image or muted looping clip shown under a changelog item on `/changelog`. */
export type ProductChangelogMedia =
	| { kind: "video"; src: string; ariaLabel: string }
	| { kind: "image"; src: string; alt: string };

export type ProductChangelogItem = {
	/** Short headline for the bullet (optional). */
	title?: string;
	/** One or two sentences — plain language, no internal codenames. */
	body: string;
	/** Patron credit — rendered as "Thanks to [portrait + handle] {for}". */
	thanks?: {
		/** Profile handle — portrait via `/api/profiles/avatar/:handle`. */
		handle: string;
		/** Clause after the chip, e.g. "for suggesting this." */
		for: string;
	};
	/** Large rounded media block under the body. */
	media?: ProductChangelogMedia;
	/** Longer follow-up paragraphs under the media (muted). */
	paragraphs?: readonly string[];
};

export type ProductChangelogRelease = {
	/** Stable key — matches What's New `id` when shipped together. */
	id: string;
	/** Patron-facing semver — shown in What's New pill and `/changelog` header. */
	versionLabel: string;
	/** Display date for the release heading. */
	dateLabel: string;
	/** Release title shown on `/changelog`. */
	headline: string;
	/** Optional one-line summary under the headline. */
	summary?: string;
	items: ProductChangelogItem[];
};

/** Newest first — append when shipping; keep prior releases for the full log. */
export const PRODUCT_CHANGELOG_RELEASES: ProductChangelogRelease[] = [
	{
		id: "2026-12-24-music",
		versionLabel: "0.5.0",
		dateLabel: "December 24, 2026",
		headline: "Music",
		summary:
			"Log the albums and songs you listen to, next to your films, series and games.",
		items: [
			{
				title: "Albums and songs",
				body: "Open Music from the header to see what people are listening to. Log an album or a song with a score and a note, favorite it, or save it to Listen later.",
				paragraphs: [
					"The albums at the top are picked from your own scores, favorites and saved music. Most songs have a 30-second preview you can play, and the page takes on the color of the cover.",
				],
			},
			{
				title: "Artists",
				body: "Artist pages have top songs, albums, singles and EPs, live albums, videos and upcoming concerts. Favorite the artists you like and find them in your diary.",
			},
			{
				title: "Search",
				body: "Music has its own tab in search, with albums and songs. You can type a title, an artist or both, and play a song from the results. Artists are under People.",
			},
			{
				title: "Your music diary",
				body: "The diary has a Music view for everything you log and everything in your connected library. See it as covers, a wall or a list. Only you can see music that comes from a connected library.",
			},
			{
				title: "Connect your music",
				body: "Connect ListenBrainz or Cider in Settings → Connections to bring in your library and log the song that is playing with one press.",
				paragraphs: [
					"Cider is an Apple Music player for your computer. While it is open there, play starts the whole song in Cider instead of the preview, and you can see and change what plays next.",
				],
			},
		],
	},
	{
		id: "2026-12-15-games-today-watchlist",
		versionLabel: "0.4.0",
		dateLabel: "December 15, 2026",
		headline: "Games, Today on Sense, and a smarter watchlist",
		summary:
			"Games join films and series, your home and watchlist now help you pick what to watch tonight, and signing in got easier and safer.",
		items: [
			{
				title: "Games",
				body: "Games now sit next to films and series. Open Games from the header to browse what people are playing right now, search games from the usual search, and log each game with a score, hours, platform and a status: Playing, Finished or Dropped.",
				media: {
					kind: "image",
					src: "/changelog/placeholder-posters.svg",
					alt: "The Games catalogue",
				},
				paragraphs: [
					"A game page has About, Where to buy, Community and Details. Where to buy shows store prices for your region, with discounts. You can write reviews, make lists of games, and keep a wishlist.",
					"Connect Steam in Settings to sign in with Steam and, if you choose, publish your Steam review when you log a game. Editing the review on Sense keeps your Sense wording.",
				],
			},
			{
				title: "Saved",
				body: "Watchlist, Wishlist and Quotes now live together on one Saved page. Old Watchlist and Quotes links still work.",
			},
			{
				title: "Today on Sense",
				body: "Home now has one pick for you each day, chosen from your whole diary, with separate picks for films and series. The pick stays the same until the day changes, and Not interested also steers future picks away from similar titles.",
				paragraphs: [
					"Mark a pick watched in one tap and undo it if you change your mind. You can also see your week, what people you follow are watching, and recommend a title back to a friend.",
				],
			},
			{
				title: "Films and series together",
				body: "Movies on the home page now holds both films and series, with a Films · Shows switch on the catalogue. Series you are watching sit between the daily pick and the catalogue, and the card shows when the next episode airs.",
			},
			{
				title: "Watch tonight",
				body: "Your watchlist opens on one title to watch tonight, picked from what you saved and what you like, with where it is streaming. Continue watching sits right under it.",
				paragraphs: [
					"Filter your watchlist by the streaming services you have in your region. Attuned members can ask for an alert when a saved title starts streaming.",
				],
			},
			{
				title: "Series in your diary",
				body: "Finishing every episode of a season or a whole series now adds that season or series to your diary on its own. Series ranks count finished seasons and complete series. In the diary, tap a series poster to see every episode and which ones you rated.",
			},
			{
				title: "Favorite people",
				body: "Favorite an actor or director from their page and turn on alerts to hear when they have something new in cinemas or streaming. Your favorites show on your profile and come first in search.",
			},
			{
				title: "Browse without an account",
				body: "People without an account can browse home, film, series, game and profile pages. Logging, following and other personal actions ask them to sign in or create an account right where they are.",
			},
			{
				title: "Sign in your way",
				body: "Sign in with Google, Apple, Discord, GitHub, Twitch, X or Steam, with a one-time email code, or with a passkey. The sign-in page remembers which method you used last.",
				paragraphs: [
					"A new Security page in Settings lists your devices, with the city each one signed in from, and lets you sign any of them out. It also shows every sign-in method on your account so you can add or remove one.",
				],
			},
			{
				title: "Sense Companion",
				body: "The browser extension shows a countdown before it logs what you just watched. Your Discord activity can include a View profile button, which you can turn off. A small Windows helper is available for showing your activity on Discord.",
			},
			{
				title: "Small touches",
				body: "Posters open smoothly into the title page, the page dims while a trailer plays, posters fade in as they load, and titles you rated 10 get a foil shine in your diary. Pages also load faster.",
				media: {
					kind: "image",
					src: "/changelog/placeholder-fixes.svg",
					alt: "Film and series pages",
				},
			},
		],
	},
	{
		id: "2026-08-20-translate-fixes-v4",
		versionLabel: "0.3.4",
		dateLabel: "August 20, 2026",
		headline: "Review translate and reliability",
		summary:
			"Translate reviews in the reader, a round of bug fixes, and Discord activity as an Attuned+ perk.",
		items: [
			{
				title: "Translate reviews",
				body: "In the full review reader, Translate sits near the top so you can read before scrolling. Sense detects the source language and keeps film and show mentions intact. Prefer a language in Settings → Language.",
				thanks: { handle: "jdc", for: "for suggesting this." },
				media: {
					kind: "image",
					src: "/changelog/placeholder-reader.svg",
					alt: "The full review reader with Translate near the top",
				},
				paragraphs: [
					"Translation follows your browser's language by default, so most of the time there is nothing to set up. If you read in a different language than your device uses, pick it once in Settings → Language and every review you open will translate into it.",
					"Very short reviews, or ones that mix several languages, can be hard to read reliably — in those cases Sense leaves the review as it was written rather than guessing. You can always switch back to the original text with one tap.",
				],
			},
			{
				title: "Bug fixes",
				body: "Auth on mobile, catalogue and detail chrome, and diary/review flows got reliability fixes so everyday browsing feels steadier.",
				thanks: { handle: "jdc", for: "for helping surface several of these." },
				media: {
					kind: "image",
					src: "/changelog/placeholder-fixes.svg",
					alt: "Catalogue and detail pages",
				},
				paragraphs: [
					"Signing in on a phone no longer gets stuck between the home page and the sign-in screen, and an expired session now takes you cleanly back to sign in instead of looping.",
					"Film and show pages keep their header and tabs steady while you scroll, and logging, editing or removing a diary entry updates the page you're on without a reload.",
				],
			},
			{
				title: "Polish",
				body: "Empty posters and cast photos use a softer placeholder when TMDb has no art, plus quieter lobby and settings cleanup.",
				media: {
					kind: "image",
					src: "/changelog/placeholder-posters.svg",
					alt: "A poster grid with a few titles that have no artwork",
				},
				paragraphs: [
					"When a title has no artwork, its tile now says so plainly — a calm “No poster available” instead of an empty frame that looks broken. Cast and crew without a photo get the same treatment.",
					"Around the app, lobbies and settings lost a few stray outlines and shadows, so pages read as one surface and the things you can tap stand out more clearly.",
				],
			},
			{
				title: "Discord activity for Pro",
				body: "Listening and Playing on profiles is an Attuned+ perk. Connect Discord when production is on.",
				media: {
					kind: "image",
					src: "/changelog/placeholder-discord.svg",
					alt: "A profile showing what someone is listening to on Discord",
				},
				paragraphs: [
					"Once Discord is connected, what you're listening to, playing or streaming can show on your profile and in your account menu — a small window into your taste in the moment.",
					"Who can see it follows your existing presence setting in Settings → Profile, so nothing becomes more public than you've already chosen. You can disconnect at any time.",
				],
			},
		],
	},
	{
		id: "2026-08-11-discord-activity-pro",
		versionLabel: "0.3.3",
		dateLabel: "August 11, 2026",
		headline: "Discord activity for Pro",
		summary:
			"Discord activity is an Attuned+ perk. Connect Discord when production is on.",
		items: [
			{
				title: "Discord activity",
				body: "Listening and Playing on profiles is included with Attuned and above. Connect Discord when production is on.",
				media: {
					kind: "image",
					src: "/changelog/placeholder-discord.svg",
					alt: "A profile with a Discord activity row",
				},
				paragraphs: [
					"Connecting takes one click from Settings → Profile. Sense only reads what Discord already shares as your status; it never posts anything on your behalf.",
				],
			},
			{
				title: "Pro perk",
				body: "When Discord activity turns on, it's included with Attuned and above — not on the free Still plan.",
				paragraphs: [
					"If you're on Still, your profile keeps working exactly as before — the activity row simply doesn't appear until you upgrade.",
				],
			},
		],
	},
	{
		id: "2026-07-03-profile-polish",
		versionLabel: "0.3.2",
		dateLabel: "July 3, 2026",
		headline: "Improved profile pages",
		summary:
			"Cleaner profile headers and smoother browsing when you visit your page or someone else's.",
		items: [
			{
				title: "Profile layout",
				body: "Stat pills, showcase, and identity details line up more reliably on narrow and wide screens — less overlap and easier scrolling through the page.",
			},
			{
				title: "Visiting other patrons",
				body: "Public profiles use the same polished header and activity affordances as your own, so browsing friends and curators feels more consistent.",
			},
		],
	},
	{
		id: "2026-07-02-patron-feedback",
		versionLabel: "0.3.1",
		dateLabel: "July 2, 2026",
		headline: "Send feedback to Sense",
		summary:
			"Report bugs, share ideas, and follow replies from the team — right from your account menu.",
		items: [
			{
				title: "Send feedback",
				body: "Open your account menu and choose Send feedback to file a bug, idea, or general note. We capture the page you were on so we can reproduce issues faster.",
			},
			{
				title: "My feedback",
				body: "See every submission and thread in My feedback. When the team replies, you get an inbox notification and can jump straight back to the conversation.",
			},
		],
	},
	{
		id: "2026-06-17-detail-social-live",
		versionLabel: "0.3.0",
		dateLabel: "June 17, 2026",
		headline: "Film detail social & live updates",
		summary:
			"See how patrons engage with a title, spot who else is on the same page, and get fresher notifications and list order — plus smoother scrolling in mobile sheets.",
		items: [
			{
				title: "Watched · Lists · Favorited · Watchlist",
				body: "Film and show pages show four chips under the community score — how many patrons logged, listed, favorited, or saved the title. Tap a chip to browse names, open lists, or jump to a profile.",
			},
			{
				title: "Who's viewing now",
				body: "When other patrons are on the same film or show page, their avatars appear in the corner with a count. Tap to see the full list. A green dot means they're active; orange means they stepped away.",
			},
			{
				title: "Choose who sees you viewing",
				body: "Settings → Profile → Presence visibility lets you stay visible to friends only (default) or show up to anyone with a public profile when you're on a title page.",
			},
			{
				title: "Notifications that stay current",
				body: "The bell menu fills in new activity as it arrives — follows, likes, list updates, and more — without refreshing the page.",
			},
			{
				title: "Ranked lists update together",
				body: "When you drag to reorder a ranked list, anyone else on that list page sees the new order right away.",
			},
			{
				title: "Review reactions in sync",
				body: "Liking or disliking a review in the reader updates the count on the film detail carousel at the same time.",
			},
			{
				title: "Sheets scroll on your phone",
				body: "Cast & crew, filmography, engagement lists, and other bottom sheets scroll normally on mobile again — no more stuck drawers.",
			},
		],
	},
	{
		id: "2026-06-15-list-discovery-polish",
		versionLabel: "0.2.9",
		dateLabel: "June 15, 2026",
		headline: "List discovery polish",
		summary:
			"Community Lists names how many public lists are trending, list detail titles read clearer at hero scale, and share copy confirms the list you copied.",
		items: [
			{
				title: "Popular lists count",
				body: "On Community → Lists, a header shows how many public lists match the active period — ordered by likes, same as the poster wall.",
			},
			{
				title: "List detail typography",
				body: "List titles on detail pages use balanced, semibold hero type so long names wrap cleanly without feeling cramped.",
			},
			{
				title: "Share toast",
				body: "Copying a list link from detail or your lists lobby shows Copied link · {title} so you know what went to the clipboard.",
			},
			{
				title: "Discovery labels",
				body: "Search empty-state people browse is labeled Patrons on Sense — discovery copy names the source instead of generic “suggested for you” wording.",
			},
		],
	},
	{
		id: "2026-06-14-favorite-quotes",
		versionLabel: "0.2.8",
		dateLabel: "June 14, 2026",
		headline: "Favorite quotes",
		summary:
			"Browse memorable lines on film and TV detail, upvote community favorites, save lines to your collection, and suggest new quotes for staff review.",
		items: [
			{
				title: "Quotes tab on detail",
				body: "Film and show pages have a dedicated Quotes tab — browse lines for the title, upvote favorites, and save lines to your collection. TV quotes are scoped by season and episode.",
			},
			{
				title: "Your saved quotes",
				body: "Saved lines live at /quotes — filter by films or shows, set visibility per save, and open the title’s Quotes tab from any row.",
			},
			{
				title: "Suggest a line",
				body: "Missing a quote? Submit it from the Quotes tab. Staff review submissions before they appear in the catalog — you’ll get a notification when yours is approved or declined.",
			},
			{
				title: "Profile strip",
				body: "Your profile shows up to three recent saves under your showcase. Visitors see public saves only; you can jump to the full collection from View all.",
			},
			{
				title: "Detail navigation",
				body: "The detail top bar is now About · Streaming · Community · Quotes — related catalogue stays on About; reviews and lists stay under Community.",
			},
		],
	},
	{
		id: "2026-06-11-taste-mobile",
		versionLabel: "0.2.7",
		dateLabel: "June 11, 2026",
		headline: "Tailored For you picks & mobile polish",
		summary:
			"The Movies For you rail reflects what you actually love and learns from dismissals — plus film detail, home, and profile are easier to use on your phone.",
		items: [
			{
				title: "Rated taste, not just volume",
				body: "For you weighs films you scored highly — not only genres you log often — so the rail tracks your real favorites instead of your most-watched categories.",
			},
			{
				title: "More variety in the row",
				body: "Suggestions spread across genres and eras instead of clustering on one kind of film, with fewer obvious blockbusters dominating the rail.",
			},
			{
				title: "Niche when your diary is niche",
				body: "If you mostly log deep cuts and festival titles, For you reaches further into the catalogue instead of defaulting to the same popular picks.",
			},
			{
				title: "From patrons with similar taste",
				body: "Highly rated titles from people you follow — and from patrons with overlapping diaries — can appear in your For you row when they match what you have not logged yet.",
			},
			{
				title: "Not interested sticks",
				body: "Dismissing a For you poster forever hides that title and downranks similar suggestions — same genre cluster, era, or language — so the rail steers away from picks you rejected.",
			},
			{
				title: "Film detail header on mobile",
				body: "Back and Share in the sticky header show as icon-only buttons on narrow screens — more room for About and Streaming tabs without crowding the bar.",
			},
			{
				title: "Reviews & stills that land centered",
				body: "Patron review quotes and background stills snap to the middle of the screen on load and after swipes, with lighter edge fades so the active slide stays fully readable.",
			},
			{
				title: "Cast & Crew on small screens",
				body: "The arc spotlight shows five larger portraits instead of eleven tiny ones, with spacing tuned so edge cards do not overlap between the cast and crew rows.",
			},
			{
				title: "Home filters on one row",
				body: "Sort chips scroll horizontally on mobile while venue, TV run, and Community period controls tuck into a compact menu — no more wrapped filter rows.",
			},
			{
				title: "Profile & navigation",
				body: "Long display names truncate in the profile sticky header, lobby chips center on narrow widths, and the bottom tab bar uses a tighter icon-only pill.",
			},
		],
	},
	{
		id: "2026-06-10-letterboxd-streak",
		versionLabel: "0.2.5",
		dateLabel: "June 10, 2026",
		headline: "Letterboxd import & diary streak",
		summary:
			"Letterboxd imports match more of your diary, and your profile streak stays aligned with the activity heatmap after a bulk import.",
		items: [
			{
				title: "Fewer unmatched Letterboxd titles",
				body: "Diary and watched CSV rows now resolve more reliably to TMDb — including when Letterboxd’s release year differs from theatrical dates (common on festival and streaming releases).",
			},
			{
				title: "Watched.csv gap-fill",
				body: "Films marked watched on Letterboxd without a diary entry can fill gaps in your Sense diary after the main import — no duplicate logs for titles you already logged.",
			},
			{
				title: "Streak matches your heatmap",
				body: "After importing Letterboxd or Anilist, your streak counter rebuilds from diary history instead of staying stuck on pre-import manual logs. Opening your profile also reconciles streak with the same dates the Diary rhythm grid uses.",
			},
		],
	},
	{
		id: "2026-06-09-share-previews",
		versionLabel: "0.2.4",
		dateLabel: "June 9, 2026",
		headline: "Link share previews",
		summary:
			"Pasting Sense links into messages and social apps now shows a proper preview image — minimal film art, taste cards, and list covers.",
		items: [
			{
				title: "Home & landing",
				body: "Sharing the site or your home catalogue shows a popular film still with the Sense wordmark — or a branded fallback when artwork is unavailable.",
			},
			{
				title: "Film & TV detail",
				body: "Movie and show links preview with a backdrop still and a small Sense mark in the corner — title and description stay in the link text, not painted on the image.",
			},
			{
				title: "Profiles & lists",
				body: "Public profile links use your taste card preview. Public lists use the list cover (custom upload or pinned title) with the same minimal Sense mark.",
			},
			{
				title: "Taste comparison links",
				body: "When you copy a comparison from Compare taste, the link opens a shareable page with the compatibility card preview — then takes you to the overlap sheet on the profile.",
			},
			{
				title: "Everywhere else",
				body: "Diary, settings, and other routes inherit a simple Sense-branded default so links never ship without a preview image.",
			},
		],
	},
	{
		id: "2026-06-09-home-reviews-detail",
		versionLabel: "0.2.3",
		dateLabel: "June 9, 2026",
		headline: "Home filters, review stills & detail rails",
		summary:
			"At-home browsing stays theatrical-free, you can pick a review still while writing, and film detail carousels are easier to scroll.",
		items: [
			{
				title: "At home vs in cinemas",
				body: "On the Movies home catalogue, the At home filter no longer surfaces titles that are only in cinemas — streaming lists stick to digital releases in your region.",
			},
			{
				title: "Pick a still when you publish",
				body: "The review composer lets you choose a TMDb backdrop still before you publish — same rail as the reader, so your hero image is set on day one.",
			},
			{
				title: "Community list likes",
				body: "Public list tiles on Community show likes once in a top-right pill on the poster — not duplicated in the bottom meta row.",
			},
			{
				title: "Smoother review & log sheets",
				body: "Review and quick-log dialogs scroll more smoothly on devices without GPU acceleration, with soft fades at the top and bottom so content does not clip harshly.",
			},
			{
				title: "Drag & step through stills and reviews",
				body: "On film detail, grab the backgrounds or reviews rail to drag-scroll horizontally. Use the side chevrons, step dots, or tap a peeking slide to jump — reviews get the same controls as stills.",
			},
			{
				title: "Profile & settings navigation",
				body: "Back from a profile or settings page returns you to where you were browsing instead of looping between Profile and Settings. Filmography footers name the patron whose catalogue you finished scrolling.",
			},
		],
	},
	{
		id: "2026-06-08-search-detail-polish",
		versionLabel: "0.2.2",
		dateLabel: "June 8, 2026",
		headline: "Catalogue search & film detail polish",
		summary:
			"Studio searches load the full catalogue, film detail awards and cast look sharper, and a few reliability fixes for streaks and streaming.",
		items: [
			{
				title: "Studio search loads every title",
				body: "Searching a studio on the home catalogue (for example A24) now keeps loading that studio's full film list as you scroll — not just the first page.",
			},
			{
				title: "Search dialog chips",
				body: "Films / TV and browse category chips in ⌘K use the same sliding pill animation as home filters. Browse preview shows Movies, TV Shows, and People — Community was removed from the empty-state rail.",
			},
			{
				title: "Monochrome cast & crew (optional)",
				body: "Settings → Experience → Monochrome cast & crew keeps headshots grayscale until you hover on film and TV detail. Off by default — previews show full color unless you opt in.",
			},
			{
				title: "Awards & festivals layout",
				body: "Partial second rows of festival logos center correctly. Generic award and premiere columns use properly sized filled icons that match the other festival marks.",
			},
			{
				title: "Streaming tab on Cozy",
				body: "The selected streaming provider is visible again on the Cozy theme — the highlight pill uses the canvas surface so it does not vanish against the card background.",
			},
			{
				title: "Diary streak stays accurate",
				body: "Your profile streak stat now stays in sync with the activity heatmap when backdated diary logs or imports would have reset the count incorrectly.",
			},
		],
	},
	{
		id: "2026-06-07-reviews-tagging-reader",
		versionLabel: "0.2.1",
		dateLabel: "June 7, 2026",
		headline: "Review tagging & reader polish",
		summary:
			"Link other films and shows inside reviews, pick a hero still, and smoother Community and detail navigation.",
		items: [
			{
				title: "Tag films & shows in reviews",
				body: "Type @ while writing to search and link another title in your review. Readers see the title as a tap-through link — no @ symbol in the finished post.",
			},
			{
				title: "Hero still on your review",
				body: "When you own the review, pick a TMDb backdrop still for the reader hero. Visitors see your choice; until you pick one, you get a simple placeholder with the still rail below.",
			},
			{
				title: "Threaded replies in the review reader",
				body: "Comment replies indent under the parent with a clear reply line and handle — easier to follow conversations on long reviews.",
			},
			{
				title: "Community Activity on first open",
				body: "Switching to Community → Activity no longer flashes an empty state while the feed is still loading.",
			},
			{
				title: "Review likes stay in sync",
				body: "Liking a review in the reader updates the count on the film detail reviews carousel right away — no refresh needed.",
			},
			{
				title: "Artwork step indicators",
				body: "Poster and background rails on film and TV detail use minimal pill steppers. Tap a pill to jump to that slide; swipe the rail as before.",
			},
		],
	},
	{
		id: "2026-06-06-detail-editorial-community",
		versionLabel: "0.2.0",
		dateLabel: "June 6, 2026",
		headline: "Editorial detail pages & Community fixes",
		summary:
			"Film and TV About tabs get cinematic review and stills rails; Community opens reliably on first visit; diary rating feels sharper.",
		items: [
			{
				title: "Reviews carousel on film & TV detail",
				body: "Patron reviews on the About tab scroll horizontally in a centered editorial rail — large quote, score, and byline. Hover a review to read the full post in the review reader.",
			},
			{
				title: "Backgrounds stills",
				body: "TMDb backdrop stills appear in a widescreen rail on film and TV detail (Movies and Shows). Save a still with the download control when you want a copy for wallpapers or references.",
			},
			{
				title: "Community loads on first visit",
				body: "Opening /home on Community no longer sticks on the loading skeleton. Your last browse tab restores correctly without needing a detour through Movies or TV first.",
			},
			{
				title: "Sharper diary rating slider",
				body: "Quick Log and the review composer use a rebuilt 0–10 rating control with clearer track fill, chevron nudges, and a live score readout. On film detail pages the accent can follow the poster palette.",
			},
			{
				title: "Hero artwork",
				body: "Detail hero backdrops pull a richer still set from TMDb, including language-neutral frames where your catalogue locale would otherwise hide them.",
			},
		],
	},
	{
		id: "2026-06-05-profile-media-upload",
		versionLabel: "0.1.0",
		dateLabel: "June 5, 2026",
		headline: "Profile uploads & settings polish",
		summary:
			"Profile photos work in production again, settings live in a sidebar, and smooth scroll is opt-in.",
		items: [
			{
				title: "Profile photos work again",
				body: "Uploading your profile picture or banner failed in production — that's fixed. Pick a new image in Settings → Profile and save; your portrait and banner should update right away.",
			},
			{
				title: "Smooth scroll, your call",
				body: "Experience → Smooth scroll adds gentle wheel inertia. It's off by default so browsing stays snappy on slower devices.",
			},
			{
				title: "Profile polish",
				body: "Films and shows split in your header stats, tab chips stay put when catalogues load, and your own profile actions are simpler.",
			},
			{
				title: "Settings sidebar",
				body: "Settings now uses a sidebar layout so account, profile, catalogue, and experience sections are easier to scan.",
			},
		],
	},
];

/** Lookup a single release by id (What's New dialog, deep links). */
export function getProductChangelogRelease(
	id: string,
): ProductChangelogRelease | null {
	return (
		PRODUCT_CHANGELOG_RELEASES.find((release) => release.id === id) ?? null
	);
}

function formatReleaseDateFromId(releaseId: string): string | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(releaseId);
	if (!match) return null;

	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const date = new Date(year, month - 1, day);
	return date.toLocaleDateString("en-US", {
		month: "long",
		day: "numeric",
		year: "numeric",
	});
}

/** Normalises stored semver — authors pass `0.2.0`; pill shows `v0.2.0`. */
export function formatReleaseVersionLabel(versionLabel: string): string {
	const trimmed = versionLabel.trim();
	if (trimmed.length === 0) return trimmed;
	return trimmed.startsWith("v") ? trimmed : `v${trimmed}`;
}

/** Pill copy above What's New slide titles — `v0.2.0 · June 6, 2026`. */
export function whatsNewReleasePillLabel(releaseId: string): string {
	const entry = getProductChangelogRelease(releaseId);
	const dateLabel =
		entry?.dateLabel ?? formatReleaseDateFromId(releaseId) ?? releaseId;
	const versionLabel = entry?.versionLabel
		? formatReleaseVersionLabel(entry.versionLabel)
		: null;

	if (versionLabel) return `${versionLabel} · ${dateLabel}`;
	return dateLabel;
}

/** `/changelog` release kicker — same version + date pairing as the dialog pill. */
export function formatChangelogReleaseKicker(
	release: ProductChangelogRelease,
): string {
	return whatsNewReleasePillLabel(release.id);
}
