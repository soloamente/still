/**
 * What's New release manifest — bump `id` when shipping new dialog copy.
 * Empty `slides` disables the dialog for that deploy.
 * Full history lives in `product-changelog.ts` (`/changelog`).
 */

/** Coded slide illustrations in `components/app/whats-new-visuals.tsx`. */
export type WhatsNewVisualId =
	| "music"
	| "games"
	| "today"
	| "watch-tonight"
	| "sign-in";

export type WhatsNewSlideMedia =
	| {
			kind: "visual";
			visual: WhatsNewVisualId;
			/** Accessible name for the illustration. */
			ariaLabel: string;
	  }
	| {
			kind: "video";
			src: string;
			/** Accessible name for the muted looping teaser. */
			ariaLabel: string;
	  }
	| {
			kind: "image";
			src: string;
			alt: string;
	  };

export type WhatsNewSlide = {
	title: string;
	/** Primary body — used when `bodyParagraphs` is omitted. */
	description: string;
	/** Optional stacked paragraphs (support-campaign style). Overrides `description` when set. */
	bodyParagraphs?: readonly string[];
	/** Inset card under the body — same pattern as the Discord Pro campaign. */
	detailCard?: {
		title: string;
		body: string;
	};
	/**
	 * Patron credit under the body — links to `/profile/{handle}`.
	 * Use for feature requests / bug reports that shipped in this step.
	 */
	thanks?: {
		handle: string;
		/** Clause after the @handle, e.g. "for suggesting this." */
		for: string;
	};
	/**
	 * Right-column (desktop) / top (mobile) media for this step.
	 * Omit to keep copy-only; prefer per-step media when available.
	 */
	media?: WhatsNewSlideMedia;
};

/** Patron credited on the stacked dialog's front card. */
export type WhatsNewContributor = {
	/** Profile handle — portrait via `/api/profiles/avatar/:handle`. */
	handle: string;
	/** Display name shown on the chip. */
	name: string;
	/** Muted role after the name, e.g. "Bug reports". */
	role: string;
};

/** Front "changelog" card — shown before the per-feature slides. */
export type WhatsNewOverview = {
	/** Card title, e.g. "August Changelog". */
	title: string;
	/** Short paragraph under the title. */
	body: string;
	/** Right-column topic pills. */
	topics: readonly string[];
	contributors?: readonly WhatsNewContributor[];
};

export type WhatsNewRelease = {
	/** Stable release key — persisted per patron when they dismiss the dialog. */
	id: string;
	/** Front changelog card; Explore walks through `slides` behind it. */
	overview: WhatsNewOverview;
	/** Full changelog / release notes — slide CTA always links here. */
	fullReleaseHref: string;
	slides: WhatsNewSlide[];
};

/**
 * Active release — every step uses the support-campaign split layout
 * (copy left / video right). Bump `id` so patrons who only saw Discord re-open.
 */
export const CURRENT_WHATS_NEW_RELEASE: WhatsNewRelease = {
	id: "2026-12-24-music",
	fullReleaseHref: "/changelog",
	overview: {
		title: "December Changelog",
		body: "Music and games join films and series, home picks one title for you each day, and your watchlist helps you choose what to watch tonight.",
		topics: ["Music", "Games", "Today on Sense", "Watch Tonight", "Sign-in"],
	},
	slides: [
		{
			title: "Music is here",
			description:
				"Open Music from the header to find albums, songs and artists. Log what you listen to with a score, play previews, and favorite the artists you like.",
			detailCard: {
				title: "Connect your music",
				body: "Connect ListenBrainz or Cider in Settings to bring in your library and log the song that is playing.",
			},
			media: {
				kind: "visual",
				visual: "music",
				ariaLabel: "Three album covers and a log for Blonde, scored 9.2",
			},
		},
		{
			title: "Games are here",
			description:
				"Open Games from the header to browse what people are playing. Log a game with a score, hours, platform and status, write reviews, make game lists, and keep a wishlist.",
			detailCard: {
				title: "Connect Steam",
				body: "Connect Steam in Settings to sign in with Steam and, if you choose, publish your Steam review when you log a game.",
			},
			media: {
				kind: "visual",
				visual: "games",
				ariaLabel:
					"Game covers and a log marked Finished, scored 8.5, 42 hours",
			},
		},
		{
			title: "Today on Sense",
			description:
				"Home now has one pick for you each day, chosen from your whole diary, with separate picks for films and series. Mark it watched in one tap, or tell Sense it is not for you.",
			media: {
				kind: "visual",
				visual: "today",
				ariaLabel:
					"Today's pick card for Interstellar with Watched and Not interested",
			},
		},
		{
			title: "Watch tonight",
			description:
				"Your watchlist opens on one title to watch tonight, with where it is streaming, and Continue watching right under it. Filter it by the services you have.",
			media: {
				kind: "visual",
				visual: "watch-tonight",
				ariaLabel:
					"Parasite as tonight's pick, with two series under Continue watching",
			},
		},
		{
			title: "Sign in your way",
			description:
				"Sign in with Google, Apple, Discord, GitHub, Twitch, X or Steam, with an email code, or with a passkey. Settings → Security shows your devices and sign-in methods.",
			media: {
				kind: "visual",
				visual: "sign-in",
				ariaLabel: "Passkey, email code and social sign-in options",
			},
		},
	],
};

/** Returns the active release when it has at least one slide. */
export function getActiveWhatsNewRelease(): WhatsNewRelease | null {
	if (CURRENT_WHATS_NEW_RELEASE.slides.length === 0) return null;
	return CURRENT_WHATS_NEW_RELEASE;
}
