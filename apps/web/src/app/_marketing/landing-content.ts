/**
 * Landing v2 copy + static data (spec: `.cursor/scratchpad.md` → "Landing
 * remake v2"). Every visible string on `/` lives here so copy review happens in
 * one file.
 */

export const LANDING_SKIP_HREF = "#main-content";

export const LANDING_METADATA_DESCRIPTION =
	"Movies, shows, anime and games on one profile. Log what you love, find people who see it like you. Sense is free to start.";

/** Top bar: browse links work without an account, so they come first. */
export const LANDING_NAV = {
	home: { href: "/", label: "Sense" },
	links: [
		{ href: "/home", label: "Movies" },
		{ href: "/home?browse=tv", label: "Shows" },
		{ href: "/games", label: "Games" },
		{ href: "/companion", label: "Extensions" },
		{ href: "/pricing", label: "Pricing" },
	],
	signIn: { href: "/sign-in", label: "Sign in" },
} as const;

/** Sign-up is open to everyone: the top, the logging example and the closing link here. */
export const LANDING_SIGN_UP = {
	href: "/sign-up",
	label: "Create account",
} as const;

/** Guests can browse the app, so the second way in needs no account. */
export const LANDING_LOOK_AROUND = {
	href: "/home",
	label: "Look around",
} as const;

export const LANDING_HERO = {
	headlineLines: ["Everything you love", "all in one place"],
	subline:
		"Log the movies, shows, anime and games you finish. Find people with your taste.",
} as const;

/** One of the large cards at the top of the page. */
export interface LandingTopCard {
	id: number;
	kind: string;
	title: string;
	facts: readonly string[];
	picture: string;
	/** Wordmark image; the title is set in type when there is none. */
	logo?: string;
	/** Card colour, taken from the picture and dark enough for white text. */
	tone: string;
	link: { href: string; label: string };
}

/**
 * Real movies, shows and anime from TMDB and games from IGDB (looked up
 * 2026-12-22). Pinned here, so `/` needs no API call.
 */
export const LANDING_TOP_CARDS = {
	label: "Movies, shows, anime and games on Sense",
	startId: 129,
	items: [
		{
			id: 30991,
			kind: "Anime",
			title: "Cowboy Bebop",
			facts: ["1998", "Action", "Sci-fi"],
			picture:
				"https://image.tmdb.org/t/p/w1280/r3mWAxM3S3no24YrRuWO3S0whsr.jpg",
			logo: "https://image.tmdb.org/t/p/w500/4W1B2tjtid9iW8TwhtBhAWoc6Y.png",
			tone: "#4a2430",
			link: { href: "/tv/30991", label: "Open Cowboy Bebop" },
		},
		{
			id: 693134,
			kind: "Movie",
			title: "Dune: Part Two",
			facts: ["2024", "Science fiction", "Adventure"],
			picture:
				"https://image.tmdb.org/t/p/w1280/87IVlclAfWL6mdicU1DDuxdwXwe.jpg",
			logo: "https://image.tmdb.org/t/p/w500/gOWf4IYBP2m1Q7dhbQJkwxH714x.png",
			tone: "#4d1d0b",
			link: { href: "/movies/693134", label: "Open Dune: Part Two" },
		},
		{
			id: 95396,
			kind: "Show",
			title: "Severance",
			facts: ["2022", "Drama", "Mystery"],
			picture:
				"https://image.tmdb.org/t/p/w1280/ixgFmf1X59PUZam2qbAfskx2gQr.jpg",
			logo: "https://image.tmdb.org/t/p/w500/yyS1tALk7t3YdTNMOvR5gsnXINA.png",
			tone: "#17333d",
			link: { href: "/tv/95396", label: "Open Severance" },
		},
		{
			id: 129,
			kind: "Movie",
			title: "Spirited Away",
			facts: ["2001", "Animation", "Fantasy"],
			picture:
				"https://image.tmdb.org/t/p/w1280/mSDsSDwaP3E7dEfUPWy4J0djt4O.jpg",
			logo: "https://image.tmdb.org/t/p/w500/AqxGz8xuldLJATDlQxJ1XLIBAc9.png",
			tone: "#3b3150",
			link: { href: "/movies/129", label: "Open Spirited Away" },
		},
		{
			id: 119133,
			kind: "Game",
			title: "Elden Ring",
			facts: ["2022", "Action", "Role-playing"],
			picture: "https://images.igdb.com/igdb/image/upload/t_1080p/scu5kw.jpg",
			logo: "https://images.igdb.com/igdb/image/upload/t_1080p/ar3m1p.png",
			tone: "#3a2d12",
			link: { href: "/games/119133", label: "Open Elden Ring" },
		},

		{
			id: 209867,
			kind: "Anime",
			title: "Frieren: Beyond Journey's End",
			facts: ["2023", "Fantasy", "Adventure"],
			picture:
				"https://image.tmdb.org/t/p/w1280/c0y8ScAJnSs5xMZ9b1lm2k9gSwz.jpg",
			logo: "https://image.tmdb.org/t/p/w500/cGGo1zKXzZ4QDyt5TyfVDHQjvlw.png",
			tone: "#3f3a1c",
			link: { href: "/tv/209867", label: "Open Frieren" },
		},
		{
			id: 25076,
			kind: "Game",
			title: "Red Dead Redemption 2",
			facts: ["2018", "Action", "Adventure"],
			picture: "https://images.igdb.com/igdb/image/upload/t_1080p/sctkgq.jpg",
			tone: "#23301d",
			link: { href: "/games/25076", label: "Open Red Dead Redemption 2" },
		},
	],
} as const satisfies {
	label: string;
	startId: number;
	items: readonly LandingTopCard[];
};

/**
 * A real title with its real cover: a TMDB title (poster path pinned here, so `/` needs no API call
 * at build or request time) or a game with its IGDB cover.
 */
export type LandingShelfItem =
	| { kind: "tmdb"; tmdbId: number; posterPath: string; title: string }
	| { kind: "game"; igdbId: number; cover: string; title: string };

/** A cover on the wall, with the interest it stands for. */
interface LandingWallCover {
	label: "Movie" | "Show" | "Anime" | "Game";
	item: LandingShelfItem;
}

/** Two rows of covers with every interest side by side. */
export const LANDING_WALL = {
	heading: "If you love it, log it",
	body: "Movies, shows, anime and games live side by side.",
	rows: [
		[
			{
				label: "Anime",
				item: {
					kind: "tmdb",
					tmdbId: 209867,
					posterPath: "/dqZENchTd7lp5zht7BdlqM7RBhD.jpg",
					title: "Frieren",
				},
			},
			{
				label: "Movie",
				item: {
					kind: "tmdb",
					tmdbId: 693134,
					posterPath: "/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg",
					title: "Dune: Part Two",
				},
			},
			{
				label: "Game",
				item: {
					kind: "game",
					igdbId: 119133,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co4jni.jpg",
					title: "Elden Ring",
				},
			},
			{
				label: "Show",
				item: {
					kind: "tmdb",
					tmdbId: 95396,
					posterPath: "/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg",
					title: "Severance",
				},
			},
			{
				label: "Game",
				item: {
					kind: "game",
					igdbId: 25076,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co1q1f.jpg",
					title: "Red Dead Redemption 2",
				},
			},
			{
				label: "Movie",
				item: {
					kind: "tmdb",
					tmdbId: 372058,
					posterPath: "/vfJFJPepRKapMd5G2ro7klIRysq.jpg",
					title: "Your Name.",
				},
			},
			{
				label: "Show",
				item: {
					kind: "tmdb",
					tmdbId: 136315,
					posterPath: "/eKfVzzEazSIjJMrw9ADa2x8ksLz.jpg",
					title: "The Bear",
				},
			},
			{
				label: "Anime",
				item: {
					kind: "tmdb",
					tmdbId: 30991,
					posterPath: "/xDiXDfZwC6XYC6fxHI1jl3A3Ill.jpg",
					title: "Cowboy Bebop",
				},
			},
			{
				label: "Game",
				item: {
					kind: "game",
					igdbId: 1942,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/coaarl.jpg",
					title: "The Witcher 3: Wild Hunt",
				},
			},
			{
				label: "Movie",
				item: {
					kind: "tmdb",
					tmdbId: 496243,
					posterPath: "/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg",
					title: "Parasite",
				},
			},
		],
		[
			{
				label: "Show",
				item: {
					kind: "tmdb",
					tmdbId: 94605,
					posterPath: "/87C0wecB8bHb1PsrKBI4kJiEkgV.jpg",
					title: "Arcane",
				},
			},
			{
				label: "Show",
				item: {
					kind: "tmdb",
					tmdbId: 76331,
					posterPath: "/z0XiwdrCQ9yVIr4O0pxzaAYRxdW.jpg",
					title: "Succession",
				},
			},
			{
				label: "Movie",
				item: {
					kind: "tmdb",
					tmdbId: 545611,
					posterPath: "/u68AjlvlutfEIcpmbYpKcdi09ut.jpg",
					title: "Everything Everywhere All at Once",
				},
			},
			{
				label: "Game",
				item: {
					kind: "game",
					igdbId: 14593,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/cobfzp.jpg",
					title: "Hollow Knight",
				},
			},
			{
				label: "Anime",
				item: {
					kind: "tmdb",
					tmdbId: 95479,
					posterPath: "/fHpKWq9ayzSk8nSwqRuaAUemRKh.jpg",
					title: "Jujutsu Kaisen",
				},
			},
			{
				label: "Show",
				item: {
					kind: "tmdb",
					tmdbId: 126308,
					posterPath: "/7O4iVfOMQmdCSxhOg1WnzG1AgYT.jpg",
					title: "Shōgun",
				},
			},
			{
				label: "Movie",
				item: {
					kind: "tmdb",
					tmdbId: 313369,
					posterPath: "/uDO8zWDhfWwoFdKS4fzkUJt0Rf0.jpg",
					title: "La La Land",
				},
			},
			{
				label: "Game",
				item: {
					kind: "game",
					igdbId: 113112,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/cob9kr.jpg",
					title: "Hades",
				},
			},
			{
				label: "Anime",
				item: {
					kind: "tmdb",
					tmdbId: 1429,
					posterPath: "/hTP1DtLGFamjfu8WqjnuQdP1n4i.jpg",
					title: "Attack on Titan",
				},
			},
			{
				label: "Movie",
				item: {
					kind: "tmdb",
					tmdbId: 335984,
					posterPath: "/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg",
					title: "Blade Runner 2049",
				},
			},
		],
	],
} as const satisfies {
	heading: string;
	body: string;
	rows: readonly (readonly LandingWallCover[])[];
};

/**
 * "One profile, every interest" — a static replica of a real Sense profile.
 * The person is fictional; The titles are real.
 */
export const LANDING_PROFILE = {
	heading: ["One profile", "every interest"],
	tabsLabel: "Interest",
	tabs: [
		{ id: "movies", label: "Movies" },
		{ id: "tv", label: "Shows" },
		{ id: "anime", label: "Anime" },
		{ id: "games", label: "Games" },
	],
	person: {
		name: "Mara Ellison",
		handle: "@mara",
		bio: "I wish my eyes could take pictures",
		/** Generated portrait of a fictional person. */
		portrait: "/landing/community/cinephiles/1.jpg",
		/** Counts under the name. */
		stats: [
			{ label: "Movies", value: 214 },
			{ label: "Shows", value: 86 },
			{ label: "Games", value: 41 },
			{ label: "Followers", value: 61 },
		],
	},
	/** Each interest has its own picture and page colour. */
	scenes: {
		movies: {
			picture:
				"https://image.tmdb.org/t/p/original/m7ynwXIvSnhxQPR6pOICrC0L2sO.jpg",
			widePicture: "/landing/wide/profile-movies.webp",
			tone: "#3a1552",
		},
		tv: {
			picture:
				"https://image.tmdb.org/t/p/original/5zmiBoMzeeVdQ62no55JOJMY498.jpg",
			widePicture: "/landing/wide/profile-tv.webp",
			tone: "#0d3f42",
		},
		anime: {
			picture:
				"https://image.tmdb.org/t/p/original/rjs5IfIv6Psl2YCSHKcluhTQGjJ.jpg",
			widePicture: "/landing/wide/profile-anime.webp",
			tone: "#17265a",
		},
		games: {
			picture: "https://images.igdb.com/igdb/image/upload/t_1080p/sc8fwr.jpg",
			widePicture: "/landing/wide/profile-games.webp",
			tone: "#3f2a0a",
		},
	},
	shelves: {
		movies: [
			// Poster paths looked up via TMDB `/movie/:id` on 2026-11-04.
			{
				kind: "tmdb",
				tmdbId: 27205,
				posterPath: "/xlaY2zyzMfkhk0HSC5VUwzoZPU1.jpg",
				title: "Inception",
			},
			{
				kind: "tmdb",
				tmdbId: 496243,
				posterPath: "/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg",
				title: "Parasite",
			},
			{
				kind: "tmdb",
				tmdbId: 129,
				posterPath: "/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg",
				title: "Spirited Away",
			},
			{
				kind: "tmdb",
				tmdbId: 157336,
				posterPath: "/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg",
				title: "Interstellar",
			},
			{
				kind: "tmdb",
				tmdbId: 335984,
				posterPath: "/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg",
				title: "Blade Runner 2049",
			},
		],
		tv: [
			// Poster paths looked up via TMDB `/tv/:id` on 2026-11-04.
			{
				kind: "tmdb",
				tmdbId: 95396,
				posterPath: "/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg",
				title: "Severance",
			},
			{
				kind: "tmdb",
				tmdbId: 136315,
				posterPath: "/eKfVzzEazSIjJMrw9ADa2x8ksLz.jpg",
				title: "The Bear",
			},
			{
				kind: "tmdb",
				tmdbId: 1396,
				posterPath: "/anFx9aTOOYqgS3v7x3R84Kz67ly.jpg",
				title: "Breaking Bad",
			},
			{
				kind: "tmdb",
				tmdbId: 100088,
				posterPath: "/dmo6TYuuJgaYinXBPjrgG9mB5od.jpg",
				title: "The Last of Us",
			},
			{
				kind: "tmdb",
				tmdbId: 94997,
				posterPath: "/7V0Ebks0GgpKvQ7QbLAIdX5dos4.jpg",
				title: "House of the Dragon",
			},
		],
		anime: [
			{
				kind: "tmdb",
				tmdbId: 209867,
				posterPath: "/dqZENchTd7lp5zht7BdlqM7RBhD.jpg",
				title: "Frieren",
			},
			{
				kind: "tmdb",
				tmdbId: 30991,
				posterPath: "/xDiXDfZwC6XYC6fxHI1jl3A3Ill.jpg",
				title: "Cowboy Bebop",
			},
			{
				kind: "tmdb",
				tmdbId: 95479,
				posterPath: "/fHpKWq9ayzSk8nSwqRuaAUemRKh.jpg",
				title: "Jujutsu Kaisen",
			},
			{
				kind: "tmdb",
				tmdbId: 1429,
				posterPath: "/hTP1DtLGFamjfu8WqjnuQdP1n4i.jpg",
				title: "Attack on Titan",
			},
			{
				kind: "tmdb",
				tmdbId: 372058,
				posterPath: "/vfJFJPepRKapMd5G2ro7klIRysq.jpg",
				title: "Your Name.",
			},
		],
		games: [
			{
				kind: "game",
				igdbId: 119133,
				cover:
					"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co4jni.jpg",
				title: "Elden Ring",
			},
			{
				kind: "game",
				igdbId: 14593,
				cover:
					"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/cobfzp.jpg",
				title: "Hollow Knight",
			},
			{
				kind: "game",
				igdbId: 113112,
				cover:
					"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/cob9kr.jpg",
				title: "Hades",
			},
			{
				kind: "game",
				igdbId: 119171,
				cover:
					"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co670h.jpg",
				title: "Baldur's Gate III",
			},
			{
				kind: "game",
				igdbId: 17000,
				cover:
					"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/coa93h.jpg",
				title: "Stardew Valley",
			},
		],
	},
} as const satisfies {
	shelves: Record<string, readonly LandingShelfItem[]>;
	[key: string]: unknown;
};

export type LandingProfileTabId = (typeof LANDING_PROFILE.tabs)[number]["id"];

/** One title to log per interest, with the controls the app shows for it. */
export interface LandingLogExample {
	id: string;
	label: string;
	title: string;
	facts: string;
	picture: string;
	/** The same picture at 2560px, for large screens. */
	widePicture: string;
	item: LandingShelfItem;
	question: string;
	options: readonly { id: string; label: string }[];
	start: string;
	rating: number;
}

export const LANDING_LOG = {
	heading: "Log it in seconds",
	body: "Drag the score and you're done. Every interest gets the questions that suit it.",
	tabsLabel: "What to log",
	save: "Save to your diary",
	/** A game still being played has no score yet, as in the app. */
	unscored: "You can score it when you finish.",
	examples: [
		{
			id: "movie",
			label: "Movie",
			title: "Dune: Part Two",
			facts: "2024 · Science fiction",
			picture:
				"https://image.tmdb.org/t/p/original/87IVlclAfWL6mdicU1DDuxdwXwe.jpg",
			widePicture: "/landing/wide/log-dune.webp",
			item: {
				kind: "tmdb",
				tmdbId: 693134,
				posterPath: "/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg",
				title: "Dune: Part Two",
			},
			question: "Where you watched it",
			options: [
				{ id: "theaters", label: "In theaters" },
				{ id: "home", label: "At home" },
			],
			start: "theaters",
			rating: 9,
		},
		{
			id: "show",
			label: "Show",
			title: "Severance",
			facts: "Season 2, episode 10",
			picture:
				"https://image.tmdb.org/t/p/original/8MtMFngDWvIdRo34rz3ao0BGBAe.jpg",
			widePicture: "/landing/wide/log-show.webp",
			item: {
				kind: "tmdb",
				tmdbId: 95396,
				posterPath: "/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg",
				title: "Severance",
			},
			question: "What you finished",
			options: [
				{ id: "episode", label: "Episode" },
				{ id: "season", label: "Season" },
				{ id: "show", label: "Whole show" },
			],
			start: "episode",
			rating: 9.5,
		},
		{
			id: "anime",
			label: "Anime",
			title: "Cowboy Bebop",
			facts: "Season 1, episode 5",
			picture:
				"https://image.tmdb.org/t/p/original/r3mWAxM3S3no24YrRuWO3S0whsr.jpg",
			widePicture: "/landing/wide/log-anime.webp",
			item: {
				kind: "tmdb",
				tmdbId: 30991,
				posterPath: "/xDiXDfZwC6XYC6fxHI1jl3A3Ill.jpg",
				title: "Cowboy Bebop",
			},
			question: "What you finished",
			options: [
				{ id: "episode", label: "Episode" },
				{ id: "season", label: "Season" },
				{ id: "show", label: "Whole show" },
			],
			start: "season",
			rating: 8.5,
		},
		{
			id: "game",
			label: "Game",
			title: "The Witcher 3",
			facts: "PC · 94 hours",
			picture: "https://images.igdb.com/igdb/image/upload/t_1080p/sctj8u.jpg",
			widePicture: "/landing/wide/log-game.webp",
			item: {
				kind: "game",
				igdbId: 1942,
				cover:
					"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/coaarl.jpg",
				title: "The Witcher 3: Wild Hunt",
			},
			question: "How it's going",
			options: [
				{ id: "playing", label: "Playing" },
				{ id: "finished", label: "Finished" },
				{ id: "dropped", label: "Dropped" },
			],
			start: "finished",
			rating: 8,
		},
	],
} as const satisfies {
	examples: readonly LandingLogExample[];
	[key: string]: unknown;
};

/** Taste, shown as two made-up people compared. */
export const LANDING_TASTE = {
	heading: "Find people who see it like you",
	body: "Sense works out your taste from your diary, then shows how close you are to anyone you meet.",
	compareLabel: "taste match",
	matchPercent: 82,
	people: [
		{ name: "Mara", portrait: "/landing/community/cinephiles/1.jpg" },
		{ name: "Jules", portrait: "/landing/community/series-bingers/1.jpg" },
	],
	sharedLabel: "They both loved",
	shared: [
		{
			kind: "tmdb",
			tmdbId: 94605,
			posterPath: "/87C0wecB8bHb1PsrKBI4kJiEkgV.jpg",
			title: "Arcane",
		},
		{
			kind: "tmdb",
			tmdbId: 496243,
			posterPath: "/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg",
			title: "Parasite",
		},
		{
			kind: "game",
			igdbId: 14593,
			cover:
				"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/cobfzp.jpg",
			title: "Hollow Knight",
		},
		{
			kind: "tmdb",
			tmdbId: 76331,
			posterPath: "/z0XiwdrCQ9yVIr4O0pxzaAYRxdW.jpg",
			title: "Succession",
		},
		{
			kind: "tmdb",
			tmdbId: 372058,
			posterPath: "/vfJFJPepRKapMd5G2ro7klIRysq.jpg",
			title: "Your Name.",
		},
	],
} as const satisfies {
	shared: readonly LandingShelfItem[];
	[key: string]: unknown;
};

/** Lists and friends. People and scores in the stills are made up. */
export const LANDING_BENTO = {
	tiles: [
		{
			id: "lists",
			label: "Lists for every mood",
			body: "Movies and shows, or games. Ranked or loose, private or public.",
		},
		{
			id: "activity",
			label: "Friends' activity",
			body: "See what the people you follow just logged and rated.",
		},
	],
	activity: [
		{
			name: "Mara",
			handle: "mara",
			verb: "Watched",
			time: "2h ago",
			score: 9.5,
			portrait: "/landing/community/cinephiles/1.jpg",
			item: {
				kind: "tmdb",
				tmdbId: 209867,
				posterPath: "/dqZENchTd7lp5zht7BdlqM7RBhD.jpg",
				title: "Frieren",
			},
		},
		{
			name: "Nico",
			handle: "nico",
			verb: "Finished",
			time: "5h ago",
			score: 8.5,
			portrait: "/landing/community/gamers/1.jpg",
			item: {
				kind: "game",
				igdbId: 14593,
				cover:
					"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/cobfzp.jpg",
				title: "Hollow Knight",
			},
		},
		{
			name: "Jules",
			handle: "jules",
			verb: "Watched",
			time: "1d ago",
			score: 9,
			portrait: "/landing/community/series-bingers/1.jpg",
			item: {
				kind: "tmdb",
				tmdbId: 126308,
				posterPath: "/7O4iVfOMQmdCSxhOg1WnzG1AgYT.jpg",
				title: "Shōgun",
			},
		},
	],
	/** A list holds movies and shows, or games, never both. */
	lists: [
		{
			title: "Worlds I'd move to",
			metaLine: "6 titles",
			items: [
				{
					kind: "tmdb",
					tmdbId: 693134,
					posterPath: "/6izwz7rsy95ARzTR3poZ8H6c5pp.jpg",
					title: "Dune: Part Two",
				},
				{
					kind: "tmdb",
					tmdbId: 209867,
					posterPath: "/dqZENchTd7lp5zht7BdlqM7RBhD.jpg",
					title: "Frieren",
				},
				{
					kind: "tmdb",
					tmdbId: 129,
					posterPath: "/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg",
					title: "Spirited Away",
				},
				{
					kind: "tmdb",
					tmdbId: 335984,
					posterPath: "/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg",
					title: "Blade Runner 2049",
				},
				{
					kind: "tmdb",
					tmdbId: 372058,
					posterPath: "/vfJFJPepRKapMd5G2ro7klIRysq.jpg",
					title: "Your Name.",
				},
				{
					kind: "tmdb",
					tmdbId: 157336,
					posterPath: "/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg",
					title: "Interstellar",
				},
			],
		},
		{
			title: "One more hour",
			metaLine: "6 games",
			items: [
				{
					kind: "game",
					igdbId: 119133,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co4jni.jpg",
					title: "Elden Ring",
				},
				{
					kind: "game",
					igdbId: 113112,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/cob9kr.jpg",
					title: "Hades",
				},
				{
					kind: "game",
					igdbId: 17000,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/coa93h.jpg",
					title: "Stardew Valley",
				},
				{
					kind: "game",
					igdbId: 14593,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/cobfzp.jpg",
					title: "Hollow Knight",
				},
				{
					kind: "game",
					igdbId: 25076,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co1q1f.jpg",
					title: "Red Dead Redemption 2",
				},
				{
					kind: "game",
					igdbId: 119171,
					cover:
						"https://images.igdb.com/igdb/image/upload/t_cover_big_2x/co670h.jpg",
					title: "Baldur's Gate III",
				},
			],
		},
		{
			title: "Seen it five times",
			metaLine: "6 titles",
			items: [
				{
					kind: "tmdb",
					tmdbId: 313369,
					posterPath: "/uDO8zWDhfWwoFdKS4fzkUJt0Rf0.jpg",
					title: "La La Land",
				},
				{
					kind: "tmdb",
					tmdbId: 30991,
					posterPath: "/xDiXDfZwC6XYC6fxHI1jl3A3Ill.jpg",
					title: "Cowboy Bebop",
				},
				{
					kind: "tmdb",
					tmdbId: 496243,
					posterPath: "/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg",
					title: "Parasite",
				},
				{
					kind: "tmdb",
					tmdbId: 545611,
					posterPath: "/u68AjlvlutfEIcpmbYpKcdi09ut.jpg",
					title: "Everything Everywhere All at Once",
				},
				{
					kind: "tmdb",
					tmdbId: 27205,
					posterPath: "/xlaY2zyzMfkhk0HSC5VUwzoZPU1.jpg",
					title: "Inception",
				},
				{
					kind: "tmdb",
					tmdbId: 136315,
					posterPath: "/eKfVzzEazSIjJMrw9ADa2x8ksLz.jpg",
					title: "The Bear",
				},
			],
		},
	],
} as const;

/** The browser extension, over an episode that just ended. */
export const LANDING_EXTENSION = {
	heading: "Finish it and it’s logged",
	body: "The Sense extension adds what you watch on Netflix, Disney+ and more to your diary.",
	href: "/companion",
	linkLabel: "See how it works",
	picture:
		"https://image.tmdb.org/t/p/original/wHNwlE6ftEpgjVbdhLXOtv1hLs0.jpg",
	widePicture:
		"https://image.tmdb.org/t/p/w1920_and_h1080_multi_faces/wHNwlE6ftEpgjVbdhLXOtv1hLs0.jpg",
	status: "Logged S1 E7",
	ask: "How was it?",
	dismiss: "Not now",
	save: "Save rating",
} as const;

export type LandingBentoTileId = (typeof LANDING_BENTO.tiles)[number]["id"];

/** FAQ — rendered with native `<details>` so answers ship in the HTML. */
export const LANDING_FAQ = {
	heading: "Questions",
	items: [
		{
			id: "what",
			question: "What is Sense?",
			answer:
				"One profile for everything you watch and play. Log it, rate it, list it, and find people whose taste matches yours.",
		},
		{
			id: "access",
			question: "Do I need an invite?",
			answer:
				"No. Sign-up is open to everyone. Create an account and you can start logging right away.",
		},
		{
			id: "games-music",
			question: "What can I log?",
			answer:
				"Movies, TV shows and anime, plus games, which are in beta. Music is still being built.",
		},
		{
			id: "free",
			question: "Is it free?",
			answer:
				"Yes. The Still plan is free forever. Paid plans add extras, and you can see them on the pricing page.",
		},
		{
			id: "import",
			question: "Can I import my history?",
			answer:
				"Yes. Bring your Letterboxd diary and ratings, or your AniList anime list, from Settings.",
		},
		{
			id: "privacy",
			question: "Who can see my activity?",
			answer:
				"You decide, log by log: public, followers, friends or only you. You can also make your whole profile private, and export or delete everything whenever you want.",
		},
		{
			id: "extension",
			question: "Is there a browser extension?",
			answer:
				"Yes. The Sense extension shows what you're watching on Discord and logs films and episodes you finish on streaming sites.",
		},
	],
} as const;

export const LANDING_CLOSING = {
	headingLines: ["Start with one", "you love"],
	/** La La Land, TMDB backdrop `nyuzfjAbuSel6dVKY4zFo95ugUf`, enlarged from 1920 to 2560. */
	picture: "/landing/closing/la-la-land.webp",
} as const;

/** Footer: browse, product and legal links; TMDB attribution is required. */
export const LANDING_FOOTER = {
	columns: [
		{
			id: "browse",
			label: "Browse",
			links: [
				{ href: "/home", label: "Movies" },
				{ href: "/home?browse=tv", label: "Shows" },
				{ href: "/games", label: "Games" },
			],
		},
		{
			id: "product",
			label: "Product",
			links: [
				{ href: "/companion", label: "Extensions" },
				{ href: "/pricing", label: "Pricing" },
				{ href: "/roadmap", label: "Roadmap" },
				{ href: "/changelog", label: "Changelog" },
				{ href: "/trust", label: "Trust" },
			],
		},
		{
			id: "legal",
			label: "Legal",
			links: [
				{ href: "/privacy", label: "Privacy" },
				{ href: "/terms", label: "Terms" },
				{ href: "/cookies", label: "Cookies" },
				{ href: "/refunds", label: "Refunds" },
			],
		},
	],
	tmdbAttribution:
		"Movie and TV data and images from TMDB. Game data and images from IGDB. Sense uses the TMDB API but is not endorsed or certified by TMDB.",
} as const;
