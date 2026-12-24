import { type PlanTierId, planFeatureRoadmapId } from "@still/plans";

/**
 * Written source for the plans and their features. `/pricing` reads the
 * database copy; `bun run plans:update` shows and applies the difference.
 *
 * `exists` means a person on that plan can use it in production today.
 * Anything else is `planned`, and has an entry in PLANNED_ROADMAP below.
 */

export const PLAN_TIERS = [
	{
		id: "still",
		name: "Still",
		sortOrder: 0,
		priceYearly: null,
		priceMonthly: null,
		tagline: "Log, rate and share everything you watch and play",
	},
	{
		id: "attuned",
		name: "Attuned",
		sortOrder: 1,
		priceYearly: 2400,
		priceMonthly: 300,
		tagline: "See the patterns in what you watch",
	},
	{
		id: "immersed",
		name: "Immersed",
		sortOrder: 2,
		priceYearly: 4800,
		priceMonthly: 600,
		tagline: "Make Sense look like you, and compare tastes",
	},
	{
		id: "devoted",
		name: "Devoted",
		sortOrder: 3,
		priceYearly: 10000,
		priceMonthly: 1200,
		tagline: "For people who want to support Sense",
	},
] as const satisfies readonly {
	id: PlanTierId;
	[key: string]: unknown;
}[];

export type PlanCatalogueFeature = {
	key: string;
	name: string;
	description: string;
	buildStatus: "exists" | "planned";
	tiers: readonly PlanTierId[];
};

const EVERYONE = ["still", "attuned", "immersed", "devoted"] as const;
const FROM_ATTUNED = ["attuned", "immersed", "devoted"] as const;
const FROM_IMMERSED = ["immersed", "devoted"] as const;
const DEVOTED_ONLY = ["devoted"] as const;

/** In the order people see them. */
export const PLAN_FEATURES: readonly PlanCatalogueFeature[] = [
	// Every plan
	{
		key: "log_movies_tv",
		name: "Movies, shows, anime and games",
		description:
			"Log what you finish and score it from 0 to 10. Rewatches count too.",
		buildStatus: "exists",
		tiers: EVERYONE,
	},
	{
		key: "tv_episode_progress",
		name: "Episode tracking",
		description:
			"Check off episodes or whole seasons and pick up where you left off.",
		buildStatus: "exists",
		tiers: EVERYONE,
	},
	{
		key: "watchlist_ratings",
		name: "Watchlist and wishlist",
		description: "Save what you want to watch or play next.",
		buildStatus: "exists",
		tiers: EVERYONE,
	},
	{
		key: "reviews_lists",
		name: "Reviews and lists",
		description: "Write reviews and make as many lists as you like.",
		buildStatus: "exists",
		tiers: EVERYONE,
	},
	{
		key: "private_lists",
		name: "Private lists",
		description: "Keep a list to yourself.",
		buildStatus: "exists",
		tiers: EVERYONE,
	},
	{
		key: "follow_feed",
		name: "Friends' activity",
		description: "Follow people and see what they log, rate and review.",
		buildStatus: "exists",
		tiers: EVERYONE,
	},
	{
		key: "leaderboard_visibility",
		name: "Community ranks",
		description: "See where you stand. Private profiles are never listed.",
		buildStatus: "exists",
		tiers: EVERYONE,
	},
	{
		key: "year_in_review",
		name: "This year in review",
		description:
			"Your top genres, best-rated titles and busiest month, ready to share.",
		buildStatus: "exists",
		tiers: EVERYONE,
	},
	{
		key: "basic_streaks_badges",
		name: "Watch streaks",
		description: "Count the days in a row you've logged something.",
		buildStatus: "exists",
		tiers: EVERYONE,
	},
	{
		key: "import_services",
		name: "Import from Letterboxd and AniList",
		description: "Bring your history and ratings with you.",
		buildStatus: "exists",
		tiers: EVERYONE,
	},
	{
		key: "mal_import",
		name: "Import from MyAnimeList",
		description: "Bring your MyAnimeList history and scores with you.",
		buildStatus: "planned",
		tiers: EVERYONE,
	},
	{
		key: "owned_titles",
		name: "Mark what you own",
		description: "Keep track of the discs and copies on your shelf.",
		buildStatus: "planned",
		tiers: EVERYONE,
	},
	// Attuned
	{
		key: "full_stats",
		name: "Every year in review",
		description: "Open any past year, not only this one.",
		buildStatus: "exists",
		tiers: FROM_ATTUNED,
	},
	{
		key: "taste_signature",
		name: "Taste signature",
		description:
			"A line on your profile that sums up your taste, worked out from your diary.",
		buildStatus: "exists",
		tiers: FROM_ATTUNED,
	},
	{
		key: "activity_signature",
		name: "Diary heatmap",
		description: "Every day you logged something, on your profile.",
		buildStatus: "exists",
		tiers: FROM_ATTUNED,
	},
	{
		key: "streaming_filters",
		name: "Rent, buy and free filters",
		description:
			"Filter movies and shows by how you can watch them in your country.",
		buildStatus: "exists",
		tiers: FROM_ATTUNED,
	},
	{
		key: "plan_identity",
		name: "Portrait ring and card",
		description:
			"A foil ring around your portrait and a membership card, in your plan's color.",
		buildStatus: "exists",
		tiers: FROM_ATTUNED,
	},
	{
		key: "watchlist_alerts",
		name: "Watchlist alerts",
		description:
			"Hear about it when something on your watchlist starts streaming in your country.",
		buildStatus: "planned",
		tiers: FROM_ATTUNED,
	},
	{
		key: "discord_activity",
		name: "Discord activity",
		description:
			"Show what you're playing or listening to on Discord on your profile.",
		buildStatus: "planned",
		tiers: FROM_ATTUNED,
	},
	{
		key: "theater_listings",
		name: "Showtimes near you",
		description: "See when a movie is playing at theaters close to you.",
		buildStatus: "planned",
		tiers: FROM_ATTUNED,
	},
	{
		key: "advanced_feed_filters",
		name: "Activity filters",
		description: "Show only reviews, only ratings, or only one person.",
		buildStatus: "planned",
		tiers: FROM_ATTUNED,
	},
	// Immersed
	{
		key: "all_themes",
		name: "All six themes",
		description: "Adds Cozy and Dreamy to the four free ones.",
		buildStatus: "exists",
		tiers: FROM_IMMERSED,
	},
	{
		key: "profile_customization",
		name: "Profile color and moving pictures",
		description:
			"Tint your profile any color, and use a GIF as your portrait or banner.",
		buildStatus: "exists",
		tiers: FROM_IMMERSED,
	},
	{
		key: "taste_overlap",
		name: "Taste match",
		description:
			"See how close your taste is to someone's, challenge them and share the result.",
		buildStatus: "exists",
		tiers: FROM_IMMERSED,
	},
	{
		key: "challenges",
		name: "Challenges",
		description: "Finish a set like Ghibli magic and earn its badge.",
		buildStatus: "exists",
		tiers: FROM_IMMERSED,
	},
	{
		key: "pinned_reviews",
		name: "Pinned reviews",
		description: "Keep your three best reviews at the top of your profile.",
		buildStatus: "exists",
		tiers: FROM_IMMERSED,
	},
	{
		key: "list_covers",
		name: "List covers and title art",
		description: "Choose the cover of a list and the lettering of its title.",
		buildStatus: "exists",
		tiers: FROM_IMMERSED,
	},
	{
		key: "list_collaboration",
		name: "Shared lists",
		description: "Invite people to edit a list with you, even a private one.",
		buildStatus: "exists",
		tiers: FROM_IMMERSED,
	},
	{
		key: "badge_prestige",
		name: "Rare badges",
		description: "Badges for how you watch, not only how much.",
		buildStatus: "planned",
		tiers: FROM_IMMERSED,
	},
	{
		key: "banner_frames",
		name: "Banner frames",
		description: "Choose how your profile banner is framed.",
		buildStatus: "planned",
		tiers: FROM_IMMERSED,
	},
	// Devoted
	{
		key: "devoted_badge",
		name: "Devoted ring and card",
		description: "The pink and violet ring and card that only Devoted has.",
		buildStatus: "exists",
		tiers: DEVOTED_ONLY,
	},
	{
		key: "beta_access",
		name: "Early access",
		description: "Try new features before everyone else.",
		buildStatus: "planned",
		tiers: DEVOTED_ONLY,
	},
	{
		key: "direct_feedback_channel",
		name: "A direct line to the team",
		description: "Send feedback straight to the people making Sense.",
		buildStatus: "planned",
		tiers: DEVOTED_ONLY,
	},
	{
		key: "inner_circle_community",
		name: "A place for Devoted members",
		description: "Talk with other members and the team about where Sense goes.",
		buildStatus: "planned",
		tiers: DEVOTED_ONLY,
	},
	{
		key: "supporters_page",
		name: "Supporters page",
		description: "Your name on a public page of the people who support Sense.",
		buildStatus: "planned",
		tiers: DEVOTED_ONLY,
	},
	{
		key: "seasonal_themes",
		name: "Seasonal themes",
		description: "Themes made for moments like festival season.",
		buildStatus: "planned",
		tiers: DEVOTED_ONLY,
	},
	{
		key: "devoted_badges",
		name: "Devoted badges",
		description: "Badges only Devoted members can have.",
		buildStatus: "planned",
		tiers: DEVOTED_ONLY,
	},
	// On no plan: kept so the staff panel shows where each one went.
	{
		key: "rivalry_mode",
		name: "Rivalry mode",
		description: "Built. Now part of Taste match.",
		buildStatus: "exists",
		tiers: [],
	},
	{
		key: "vote_on_features",
		name: "Vote on upcoming features",
		description: "Built. Everyone can vote on the public roadmap.",
		buildStatus: "exists",
		tiers: [],
	},
	{
		key: "app_credits",
		name: "Name in app credits",
		description: "Now part of the Supporters page.",
		buildStatus: "planned",
		tiers: [],
	},
];

type RoadmapPlacement = {
	area: string;
	status: "exploring" | "planned" | "in_progress";
	/** For staff only: what is left to do. */
	staffNote: string;
};

/** Where each promise sits on the public roadmap. No dates: none are decided. */
export const PLANNED_ROADMAP: Record<string, RoadmapPlacement> = {
	watchlist_alerts: {
		area: "Watchlist",
		status: "in_progress",
		staffNote:
			"Built. syncWatchlistStreamingAlerts needs a production schedule: only the local scheduler runs it.",
	},
	badge_prestige: {
		area: "Achievements",
		status: "in_progress",
		staffNote:
			"Built. runEvaluator needs a production schedule: only challenge and import badges are awarded without it.",
	},
	discord_activity: {
		area: "Profile",
		status: "in_progress",
		staffNote:
			"Built. Confirm DISCORD_ACTIVITY_ENABLED and the presence Worker in production.",
	},
	banner_frames: {
		area: "Profile",
		status: "planned",
		staffNote:
			"Banners already render frames. MeProfileExpressionSettings, the picker, is not on any screen.",
	},
	mal_import: {
		area: "Import",
		status: "planned",
		staffNote: "The old plan list said this worked. It was never built.",
	},
	theater_listings: {
		area: "Movies",
		status: "planned",
		staffNote:
			"Needs a showtimes source. TMDB only has release dates by country.",
	},
	advanced_feed_filters: {
		area: "Community",
		status: "planned",
		staffNote: "Activity has Following and Discover, and no filter by kind.",
	},
	beta_access: {
		area: "Devoted",
		status: "planned",
		staffNote: "Needs a way to turn a feature on for one plan.",
	},
	direct_feedback_channel: {
		area: "Devoted",
		status: "planned",
		staffNote: "Not started.",
	},
	inner_circle_community: {
		area: "Devoted",
		status: "planned",
		staffNote: "Not started.",
	},
	supporters_page: {
		area: "Devoted",
		status: "planned",
		staffNote: "Also covers the old Name in app credits perk.",
	},
	seasonal_themes: {
		area: "Devoted",
		status: "planned",
		staffNote: "Not started.",
	},
	devoted_badges: {
		area: "Devoted",
		status: "planned",
		staffNote: "Not started.",
	},
	owned_titles: {
		area: "Diary",
		status: "exploring",
		staffNote: "The old plan list said this worked. It was never built.",
	},
};

/** The public roadmap entry for every feature still to come. */
export function plannedRoadmapItems() {
	return PLAN_FEATURES.filter(
		(feature) => feature.buildStatus === "planned" && feature.tiers.length > 0,
	).map((feature, index) => {
		const placement = PLANNED_ROADMAP[feature.key];
		if (!placement) throw new Error(`No roadmap entry for ${feature.key}`);
		return {
			id: planFeatureRoadmapId(feature.key),
			title: feature.name,
			summary: feature.description,
			sortOrder: index,
			...placement,
		};
	});
}
