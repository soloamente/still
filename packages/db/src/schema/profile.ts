import { relations } from "drizzle-orm";
import {
	boolean,
	date,
	index,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { contentVisibility } from "./visibility";

/** Cached rule-based taste copy (Sense identity core). */
export type TasteSignatureConfidence = "low" | "medium" | "high";

export type TasteArchetype =
	| "forming"
	| "contrarian"
	| "genre-purist"
	| "dual-affinity"
	| "generous"
	| "selective"
	| "genre-led"
	| "eclectic"
	| "curator";

export interface TasteSignatureJson {
	archetype?: TasteArchetype;
	headlineSelf?: string;
	headlineVisitor?: string;
	/** Backward compat — mirrors headlineSelf when dual fields exist */
	headline: string;
	confidence: TasteSignatureConfidence;
}

/** TV diary granularity mirrored on profile showcase tiles. */
export type ShowcaseTvLogScope = "show" | "season" | "episode";

/** Up to 4 patron-curated identity slots on the profile hero (film · TV · review). */
export type ShowcaseItem =
	| { kind: "movie"; id: number }
	| {
			kind: "tv";
			id: number;
			/** Whole series when omitted — legacy rows without scope. */
			logScope?: ShowcaseTvLogScope;
			seasonNumber?: number;
			episodeNumber?: number;
	  }
	| { kind: "review"; id: string }
	/** Profile **Games** side spotlight — IGDB id of a game the patron logged. */
	| { kind: "game"; id: number };

/**
 * One row per `user`. Holds the Letterboxd-style social handle plus all the
 * customization knobs the planning doc calls out (banner, accent override,
 * favorite films, section order, theme prefs, pronouns, location...).
 *
 * Auth tables stay vendor-managed by Better Auth; this table is owned by
 * the application and is always inserted alongside user creation.
 */
export const profile = pgTable(
	"profile",
	{
		userId: text("user_id")
			.primaryKey()
			.references(() => user.id, { onDelete: "cascade" }),
		// Lowercased letterboxd-style handle: a-z 0-9 _ . - between 2 and 24 chars
		handle: text("handle").notNull().unique(),
		displayName: text("display_name").notNull(),
		bio: text("bio"),
		pronouns: text("pronouns"),
		location: text("location"),
		website: text("website"),
		/** Calendar date for age verification; optional public month/day via preferences. */
		birthDate: date("birth_date"),
		// Banner image stored in Vercel Blob (or any S3-compatible) — full URL.
		bannerUrl: text("banner_url"),
		// Hex override for the cinematic accent color; null = use Desert Orange.
		accentColor: text("accent_color"),
		// Letterboxd-like "Favorite Films" grid (4–8 TMDb ids).
		favoriteMovieIds: jsonb("favorite_movie_ids")
			.$type<number[]>()
			.default([])
			.notNull(),
		// Drag-and-drop ordering of public profile sections. Default mirrors
		// Letterboxd: about, recently-watched, recent-reviews, popular-lists.
		sectionOrder: jsonb("section_order")
			.$type<string[]>()
			.default([
				"about",
				"favorite_films",
				"recently_watched",
				"recent_reviews",
				"lists",
				"achievements",
			])
			.notNull(),
		/** IANA zone from the browser, e.g. `Europe/Rome`. Null means UTC. */
		timeZone: text("time_zone"),
		// Free-form preference jsonb — keyboard shortcuts, hidden columns, etc.
		preferences: jsonb("preferences")
			.$type<Record<string, unknown>>()
			.default({})
			.notNull(),
		// Lightweight stats cache, updated by triggers/jobs so the profile page
		// doesn't have to run a dozen counts on every render.
		statsCache: jsonb("stats_cache")
			.$type<{
				filmsLogged?: number;
				thisYear?: number;
				following?: number;
				followers?: number;
				reviewsCount?: number;
				listsCount?: number;
				watchlistCount?: number;
				levelPoints?: number;
			}>()
			.default({})
			.notNull(),
		defaultVisibility: contentVisibility("default_visibility")
			.default("public")
			.notNull(),
		isPrivate: boolean("is_private").default(false).notNull(),
		/** Polar-synced tier — defaults to free Still. */
		subscriptionTier: text("subscription_tier").default("still").notNull(),
		/** Staff-assigned tier override; wins over subscriptionTier. */
		planOverride: text("plan_override"),
		polarCustomerId: text("polar_customer_id"),
		polarSubscriptionId: text("polar_subscription_id"),
		/** Billing cadence from Polar — month | year. */
		subscriptionInterval: text("subscription_interval"),
		/** Polar subscription lifecycle — active | past_due | canceled. */
		subscriptionStatus: text("subscription_status"),
		referredByUserId: text("referred_by_user_id").references(() => user.id, {
			onDelete: "set null",
		}),
		referralDiscountRedeemed: boolean("referral_discount_redeemed")
			.default(false)
			.notNull(),
		/** Shareable invite code — unique per patron when assigned. */
		referralCode: text("referral_code").unique(),
		/** Ordered review ids (max 3) shown on profile hero — ST.3 signature reviews. */
		pinnedReviewIds: jsonb("pinned_review_ids")
			.$type<string[]>()
			.default([])
			.notNull(),
		/** Ordered quote save ids (max 3) shown on profile — pinned from `/quotes`. */
		pinnedQuoteSaveIds: jsonb("pinned_quote_save_ids")
			.$type<string[]>()
			.default([])
			.notNull(),
		/** Patron-curated showcase strip (max 4) — film, TV, or review identity slots. */
		showcaseItems: jsonb("showcase_items")
			.$type<ShowcaseItem[]>()
			.default([])
			.notNull(),
		/** Auto-generated taste headline — see `recomputeUserTasteSignature`. */
		tasteSignature: jsonb("taste_signature").$type<TasteSignatureJson | null>(),
		tasteSignatureComputedAt: timestamp("taste_signature_computed_at"),
		onboardedAt: timestamp("onboarded_at"),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		uniqueIndex("profile_handle_lower_idx").on(table.handle),
		index("profile_display_name_idx").on(table.displayName),
		index("profile_referred_by_user_idx").on(table.referredByUserId),
	],
);

/**
 * Directed graph: A follows B. The composite PK guarantees uniqueness;
 * lookups in either direction get their own index.
 */
export const follow = pgTable(
	"follow",
	{
		followerId: text("follower_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		followingId: text("following_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		// Mutual-follow flag is denormalized for fast "are these two friends?"
		// checks; both rows toggle this when reciprocal.
		isMutual: boolean("is_mutual").default(false).notNull(),
	},
	(table) => [
		primaryKey({ columns: [table.followerId, table.followingId] }),
		index("follow_following_idx").on(table.followingId),
		index("follow_follower_idx").on(table.followerId),
	],
);

/**
 * "Block" relation — distinct from `follow` so we can enforce visibility
 * rules without consulting two tables.
 */
export const block = pgTable(
	"block",
	{
		blockerId: text("blocker_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		blockedId: text("blocked_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		reason: text("reason"),
	},
	(table) => [
		primaryKey({ columns: [table.blockerId, table.blockedId] }),
		index("block_blocked_idx").on(table.blockedId),
		index("block_blocker_idx").on(table.blockerId),
	],
);

/** Helper type for the section_order jsonb so app code stays typed. */
export type ProfileSection =
	| "about"
	| "favorite_films"
	| "recently_watched"
	| "recent_reviews"
	| "lists"
	| "achievements"
	| "stats"
	| "diary";

export const profileRelations = relations(profile, ({ one }) => ({
	user: one(user, {
		fields: [profile.userId],
		references: [user.id],
	}),
}));

export const followRelations = relations(follow, ({ one }) => ({
	follower: one(user, {
		fields: [follow.followerId],
		references: [user.id],
		relationName: "follower",
	}),
	following: one(user, {
		fields: [follow.followingId],
		references: [user.id],
		relationName: "following",
	}),
}));
