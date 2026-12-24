import { APP_NAME } from "@/lib/app-brand";

/** Words and examples for the public `/companion` page. */

export const COMPANION_PAGE_META = {
	title: "Sense Companion",
	description: `${APP_NAME} Companion shows what you’re watching on Discord and Sense, and can log when you finish.`,
} as const;

/** The one episode the page follows, from the player to the diary. */
export const COMPANION_EXAMPLE = {
	title: "Stranger Things",
	episode: "S2 E9",
	episodeName: "The Gate",
	service: "Netflix",
	/** TMDB `/tv/66732`. */
	posterPath: "/uOOtwVbSr4QDjAGIifLDwpb2Pdl.jpg",
	/** The wide file is made from the same picture. */
	picture:
		"https://image.tmdb.org/t/p/original/56v2KjBlU4XaOv9rVYEQypROD7P.jpg",
	widePicture: "/companion/wide/stranger-things.webp",
	durationSec: 3720,
} as const;

export const COMPANION_HERO = {
	headlineLines: ["Watch it", "and it’s logged"],
	subline: `The ${APP_NAME} extension adds what you finish to your diary and shows friends what you’re watching.`,
	storeLabel: "Add to Chrome",
	storeNote: "Free for Chrome and Edge on a computer",
	/** Phones can't install it. */
	touchNote: "Works on a computer. Open the link there.",
	copyLabels: { idle: "Copy link", copied: "Copied", failed: "Couldn’t copy" },
} as const;

/** The extension's own words over the player. */
export const COMPANION_NOTICE = {
	countdown: "Auto Log in...",
	ask: "How was it?",
	dismiss: "Not now",
	save: "Save rating",
} as const;

/** The five services the extension supports, each with a title found there. */
export const COMPANION_SERVICES = [
	{
		service: "Netflix",
		logoSrc: "/companion/services/netflix.png",
		logoSize: [1675, 460],
		logoHeight: 22,
		tmdbId: 66732,
		title: "Stranger Things",
		posterPath: "/uOOtwVbSr4QDjAGIifLDwpb2Pdl.jpg",
	},
	{
		service: "Disney+",
		logoSrc: "/companion/services/disney.png",
		logoSize: [1250, 684],
		logoHeight: 34,
		tmdbId: 508442,
		title: "Soul",
		posterPath: "/hm58Jw4Lw8OIeECIq5qyPYhAeRJ.jpg",
	},
	{
		service: "Prime Video",
		logoSrc: "/companion/services/prime.png",
		logoSize: [1494, 475],
		logoHeight: 26,
		tmdbId: 95557,
		title: "Invincible",
		posterPath: "/4tblBrslcKSifMVZ3TmtT2ukMor.jpg",
	},
	{
		service: "Apple TV+",
		logoSrc: "/companion/services/apple.png",
		logoSize: [960, 485],
		logoHeight: 24,
		tmdbId: 95396,
		title: "Severance",
		posterPath: "/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg",
	},
	{
		service: "HBO Max",
		logoSrc: "/companion/services/hbo-max.png",
		logoSize: [1000, 159],
		logoHeight: 16,
		tmdbId: 100088,
		title: "The Last of Us",
		posterPath: "/dmo6TYuuJgaYinXBPjrgG9mB5od.jpg",
	},
] as const;

export const COMPANION_DIARY = {
	heading: "It’s in your diary",
	body: "Marked as watched at home. The score is the one you give it.",
	servicesLabel: "Works on",
} as const;

/** Where other people see it. The person is made up, as on the landing page. */
export const COMPANION_STATUS = {
	watching: "Watching with Sense",
	person: {
		name: "Mara",
		fullName: "Mara Ellison",
		handle: "@mara",
		portrait: "/landing/community/cinephiles/1.jpg",
	},
	discord: {
		heading: "Friends see it on Discord",
		body: "Your status shows the episode while it plays. Discord needs a small Windows app, linked below.",
		buttonLabel: "View profile",
	},
	profile: {
		heading: "And on your profile",
		body: "It shows while you watch. You choose who sees it.",
		/** Just before the extension logs it. */
		positionSec: 3348,
		/** Taken from the picture's sky. */
		pageTone: "#33110b",
	},
} as const;

export const COMPANION_SETUP = {
	heading: "Set up in three steps",
	body: "It takes a couple of minutes.",
	edgeLabel: "Edge Add-ons",
	pairLabel: "Open settings",
	/** Signs you in first when you need to. */
	pairHref: "/sign-in?from=/me/settings/connections",
	steps: [
		{
			id: "install",
			title: "Add the extension",
			body: "Get it from the Chrome Web Store. Edge can install it from there too.",
		},
		{
			id: "pair",
			title: "Pair with Sense",
			body: "In Settings, open Connections, then Browser extension. Copy the code into the extension.",
		},
		{
			id: "discord",
			title: "Add Discord, if you use it",
			body: "Keep Discord open on your PC and install Sense Discord Helper, which passes along what you’re watching.",
		},
	],
} as const;

export type CompanionStepId = (typeof COMPANION_SETUP.steps)[number]["id"];

/** The small Windows helper that hands Watching to Discord desktop. */
export const COMPANION_DISCORD_HELPER = {
	anchorId: "discord-helper",
	downloadLabel: "Download for Windows",
	phoneLabel: "Open this page on your PC to download it.",
	note: "For Windows 10 and 11. Remove it any time from Installed apps.",
	smartScreenNote:
		"Windows may not recognise the app yet. Choose More info, then Run anyway.",
} as const;

export type CompanionFaqItem = {
	id: string;
	question: string;
	answer: string;
};

export const COMPANION_FAQ_ITEMS: readonly CompanionFaqItem[] = [
	{
		id: "sites",
		question: "Which services does it work with?",
		answer:
			"It’s made for Netflix, Disney+, Prime Video, Apple TV+ and HBO Max, in Chrome and Edge on a computer. It also looks for long videos on other sites.",
	},
	{
		id: "other-sites",
		question: "Does it read other sites?",
		answer:
			"It looks for long videos on other sites too, eight minutes or more, so it can show what you’re watching there and log it when Sense knows the title. It ignores YouTube and X.",
	},
	{
		id: "autolog",
		question: "Does it rate titles for me?",
		answer:
			"No. It adds the title to your diary without a score, then asks how it was. Rate it from 0 to 10, or choose Not now.",
	},
	{
		id: "repeat",
		question: "What if I watch something twice?",
		answer:
			"The same movie or episode isn’t logged again for twelve hours, so going back a scene won’t add a second entry.",
	},
	{
		id: "discord-required",
		question: "Do I need Discord?",
		answer:
			"No. Logging and your profile work without it. To show what you’re watching on Discord, keep the desktop app open on the same computer, with Sense Discord Helper installed. The helper is for Windows for now.",
	},
	{
		id: "privacy",
		question: "Who can see what I’m watching?",
		answer:
			"On Sense, people you follow who follow you back, or everyone signed in if you make your online status public. On Discord, anyone who can see your status. You can turn off sharing on Sense in Settings.",
	},
	{
		id: "cost",
		question: "Is it free?",
		answer:
			"Yes, including showing what you’re watching on your profile. Showing your other Discord activity there, like music, needs a paid plan.",
	},
] as const;

/** The page ends on the picture it opened with. */
export const COMPANION_CLOSING = {
	headingLines: ["Let tonight", "log itself"],
	/** Fallout, TMDB backdrop `cIgHBLTMbcIkS0yvIrUUVVKLdOz`. */
	picture: "/companion/wide/fallout.webp",
	/** The ground at the foot of the picture; the footer continues it. */
	endColor: "#140d05",
} as const;
