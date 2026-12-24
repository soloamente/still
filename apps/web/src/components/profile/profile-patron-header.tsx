import type { PlanTierId } from "@still/plans";
import { cn } from "@still/ui/lib/utils";
import { PersonCreditPortrait } from "@/components/movie/person-credit-portrait";
import { ProfileNowListening } from "@/components/music/now-listening";
import { PatronPortraitWithAura } from "@/components/profile/patron-portrait-with-aura";
import {
	ProfileAboutCollapsible,
	ProfilePatronMetaLine,
} from "@/components/profile/profile-about-collapsible";
import { ProfileDiscordActivityLive } from "@/components/profile/profile-discord-activity-live";
import { ProfileDiscordActivityRow } from "@/components/profile/profile-discord-activity-row";
import { openProfileFollows } from "@/components/profile/profile-follows-drawer";
import { ProfileHeroMediaLayer } from "@/components/profile/profile-hero-media-layer";
import { ProfilePatronActions } from "@/components/profile/profile-patron-actions";
import { openProfilePersonFavorites } from "@/components/profile/profile-person-favorites-drawer";
import { ProfilePinnedReviewsStrip } from "@/components/profile/profile-pinned-reviews-strip";
import type { ProfileReviewRow } from "@/components/profile/profile-reviews-panel";
import { ProfileSavedQuotesStrip } from "@/components/profile/profile-saved-quotes-strip";
import { ProfileShowcaseStrip } from "@/components/profile/profile-showcase-strip";
import { ProfileStatCell } from "@/components/profile/profile-stat-cell";
import { ProfileStreakStatCell } from "@/components/profile/profile-streak-stat-cell";
import { ProfileTasteCategoryPill } from "@/components/profile/profile-taste-signature";
import type { ProfileDiscordActivity } from "@/lib/fetch-profile-discord-activity-client";
import type { ProfileBannerFrameId } from "@/lib/profile-appearance";
import { profileBannerImageUrl } from "@/lib/profile-banner";
import type { ProfileCategory } from "@/lib/profile-category";
import {
	PROFILE_HERO_BAND_CLASSNAME,
	PROFILE_HERO_LOWER_HALF_SLOT_CLASSNAME,
	PROFILE_HERO_PORTRAIT_SHADOW_CLASSNAME,
	PROFILE_HERO_PORTRAIT_STRADDLE_CLASSNAME,
	PROFILE_HERO_STAT_ROW_MOBILE_LIFT_CLASSNAME,
	PROFILE_HERO_STAT_ROW_OVERLAY_CLASSNAME,
} from "@/lib/profile-hero-layout";
import { profileMediaCacheKey } from "@/lib/profile-media-cache-key";
import type { ProfileShowcaseTile } from "@/lib/profile-showcase";
import type { SavedQuoteLobbyItem } from "@/lib/quote-saved-types";
import type { TasteSignatureJson } from "@/lib/sense-taste-signature";
import type { StaffRole } from "@/lib/staff-role-labels";

/** Hero portrait straddles the banner — half on canvas, half on card body. */
const PROFILE_HERO_PORTRAIT_CLASSNAME = "size-28 sm:size-32";
const PROFILE_HERO_PORTRAIT_IMAGE_PX = 128;

/**
 * Flanking stat pills must stay out of the portrait column (half width + shadow + gap).
 * On very narrow viewports we stack pills below the portrait instead — see stat row classes.
 */
const PROFILE_STAT_FLANK_MAX_WIDTH_CLASSNAME =
	"max-w-[calc(50%-4rem)] sm:max-w-[calc(50%-4.5rem)]";

/** Horizontal gutters for lobby body content on `bg-card` (matches profile page `px-4 py-6 sm:p-8`). */
export const PROFILE_LOBBY_BODY_GUTTER_CLASSNAME = "px-4 sm:px-8";

type ProfilePatronHeaderProps = {
	handle: string;
	displayName: string;
	pronouns: string | null;
	bio: string | null;
	avatarUrl: string | null;
	initials: string;
	stats: { followers: number; following: number };
	location: string | null;
	website: string | null;
	birthdayDisplay?: string | null;
	isMe: boolean;
	targetUserId: string;
	bannerUrl: string | null;
	bannerFrame?: ProfileBannerFrameId;
	accentColor: string | null;
	/** Diary title counts for the stats grid (distinct films vs TV shows). */
	moviesCount: number;
	tvCount: number;
	/** Saved cast/crew Favorites — opens drawer; show 0 for owner parity. */
	personFavoritesCount: number;
	tasteSignature?: TasteSignatureJson | null;
	pinnedReviews?: ProfileReviewRow[];
	showcaseItems?: ProfileShowcaseTile[];
	savedQuotesPreview?: SavedQuoteLobbyItem[];
	pinnedQuoteSaveIds?: string[];
	canCompareTaste?: boolean;
	initialTasteCompareOpen?: boolean;
	avatarIsAnimated?: boolean;
	bannerIsAnimated?: boolean;
	profilePortraitGrayscaleUntilHover?: boolean;
	planTier?: PlanTierId | string | null;
	staffRole?: StaffRole | null;
	/** Profile owner has Attuned activity signature entitlement. */
	activitySignatureEnabled?: boolean;
	/** Live Discord activity when visible to the signed-in viewer. */
	discordActivity?: ProfileDiscordActivity | null;
	/** Signed-in viewer id — enables live Discord activity polling on hero. */
	viewerId?: string | null;
	/** Which side of the profile is showing — the stats, showcase and signature reviews follow it. */
	category?: ProfileCategory;
	/** Games side stat pills. */
	gameCounts?: { games: number; reviews: number };
};

/**
 * Patron identity — full-bleed banner backdrop, overlapping portrait, detail-motion CTAs.
 */
export function ProfilePatronHeader({
	handle,
	displayName,
	pronouns,
	bio,
	avatarUrl,
	initials,
	stats,
	location,
	website,
	birthdayDisplay,
	isMe,
	targetUserId,
	bannerUrl,
	bannerFrame = "none",
	accentColor,
	moviesCount,
	tvCount,
	personFavoritesCount,
	tasteSignature,
	pinnedReviews = [],
	showcaseItems = [],
	savedQuotesPreview = [],
	pinnedQuoteSaveIds = [],
	canCompareTaste,
	initialTasteCompareOpen,
	avatarIsAnimated,
	bannerIsAnimated,
	profilePortraitGrayscaleUntilHover,
	planTier = null,
	staffRole = null,
	activitySignatureEnabled = true,
	discordActivity = null,
	viewerId = null,
	category = "screen",
	gameCounts = { games: 0, reviews: 0 },
}: ProfilePatronHeaderProps) {
	const isGames = category === "games";
	// Signature reviews: each side shows only its own pins (game reviews carry `gameId`).
	const categoryPinnedReviews = pinnedReviews.filter((row) =>
		isGames ? row.game != null : row.game == null,
	);
	const accent = accentColor?.trim() || "#c45c26";
	const hasBanner = Boolean(bannerUrl?.trim());
	const bannerSrc = hasBanner
		? profileBannerImageUrl(handle, profileMediaCacheKey(bannerUrl))
		: null;
	const hasPortrait = Boolean(avatarUrl?.trim());
	const trimmedBio = bio?.trim() ?? "";

	const portraitNode = (
		<div
			className={cn(
				"relative z-20 overflow-visible",
				PROFILE_HERO_PORTRAIT_CLASSNAME,
			)}
		>
			{/* Card-colored glow — wraps evenly around the portrait */}
			<div className={PROFILE_HERO_PORTRAIT_SHADOW_CLASSNAME} aria-hidden />
			{hasPortrait ? (
				<PatronPortraitWithAura
					handle={handle}
					avatarUrl={avatarUrl}
					name={displayName || initials}
					isAnimated={avatarIsAnimated}
					grayscaleUntilHover={profilePortraitGrayscaleUntilHover ?? true}
					className="size-full rounded-full"
					width={PROFILE_HERO_PORTRAIT_IMAGE_PX}
					height={PROFILE_HERO_PORTRAIT_IMAGE_PX}
					planTier={planTier}
					staffRole={staffRole}
					presencePicker="center"
				/>
			) : (
				<div className="size-full overflow-hidden rounded-full">
					<PersonCreditPortrait
						name={displayName || initials}
						profilePath={null}
						grayscale
						sizes="(max-width: 640px) 112px, 128px"
					/>
				</div>
			)}
		</div>
	);

	return (
		<header className="relative isolate mb-8 shrink-0 overflow-visible">
			<div className="relative z-10 overflow-visible">
				{/* Banner floor — media bottom + PFP center both pin here */}
				<div className={cn(PROFILE_HERO_BAND_CLASSNAME, "overflow-visible")}>
					<ProfileHeroMediaLayer
						bannerSrc={bannerSrc}
						bannerIsAnimated={bannerIsAnimated}
						accent={accent}
						bannerFrame={bannerFrame}
					/>
					<div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center">
						<div
							className={cn(
								"pointer-events-auto",
								PROFILE_HERO_PORTRAIT_STRADDLE_CLASSNAME,
							)}
						>
							{portraitNode}
						</div>
					</div>
				</div>

				{/* Stat pills — films/shows first, then taste; social stats on the right */}
				<div
					className={cn(
						PROFILE_HERO_LOWER_HALF_SLOT_CLASSNAME,
						PROFILE_HERO_STAT_ROW_MOBILE_LIFT_CLASSNAME,
						"max-[400px]:h-auto max-[400px]:min-h-14",
					)}
				>
					<div
						className={cn(
							PROFILE_HERO_STAT_ROW_OVERLAY_CLASSNAME,
							"max-[400px]:relative max-[400px]:flex max-[400px]:flex-col max-[400px]:items-center max-[400px]:gap-2 max-[400px]:py-2",
						)}
					>
						<div
							className={cn(
								"pointer-events-auto flex min-w-0 flex-wrap items-center gap-1.5",
								PROFILE_STAT_FLANK_MAX_WIDTH_CLASSNAME,
								"max-[400px]:max-w-none max-[400px]:justify-center",
							)}
						>
							{isGames ? (
								<>
									<ProfileStatCell
										variant="pill"
										value={gameCounts.games}
										label="games"
									/>
									<ProfileStatCell
										variant="pill"
										value={gameCounts.reviews}
										label="reviews"
										ariaLabel={`${gameCounts.reviews} game reviews`}
									/>
								</>
							) : (
								<>
									<ProfileStatCell
										variant="pill"
										value={moviesCount}
										label="films"
									/>
									<ProfileStatCell
										variant="pill"
										value={tvCount}
										label="shows"
									/>
									<ProfileStatCell
										variant="pill"
										value={personFavoritesCount}
										label="Favorites"
										ariaLabel={`${personFavoritesCount} Favorites`}
										onClick={() =>
											openProfilePersonFavorites({ handle, isOwner: isMe })
										}
									/>
									{/* Taste signature is built from the film/TV diary. */}
									{tasteSignature ? (
										<ProfileTasteCategoryPill
											tasteSignature={tasteSignature}
											perspective={isMe ? "self" : "visitor"}
										/>
									) : null}
								</>
							)}
						</div>
						<div
							className={cn(
								"pointer-events-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5",
								PROFILE_STAT_FLANK_MAX_WIDTH_CLASSNAME,
								"max-[400px]:max-w-none max-[400px]:justify-center",
							)}
						>
							<ProfileStatCell
								variant="pill"
								value={stats.followers}
								label="followers"
								onClick={() =>
									openProfileFollows({ targetUserId, tab: "followers" })
								}
							/>
							<ProfileStatCell
								variant="pill"
								value={stats.following}
								label="following"
								onClick={() =>
									openProfileFollows({ targetUserId, tab: "following" })
								}
							/>
							<ProfileStreakStatCell
								handle={handle}
								isMe={isMe}
								activitySignatureEnabled={activitySignatureEnabled}
							/>
						</div>
					</div>
				</div>

				<div className="relative mx-auto max-w-lg px-2 pt-3 text-center sm:px-4">
					{/* Name */}
					<h1 className="text-balance font-semibold text-2xl text-foreground leading-none sm:text-3xl">
						{displayName}
					</h1>

					{/* Handle */}
					<p className="mt-1.5 text-pretty text-base text-muted-foreground sm:text-lg">
						@{handle}
					</p>

					<ProfilePatronMetaLine
						pronouns={pronouns}
						location={location}
						website={website}
						birthdayDisplay={birthdayDisplay}
					/>

					{/* Bio — compact pill directly under identity meta */}
					{trimmedBio ? (
						<p className="mx-auto mt-3 w-fit max-w-md text-balance rounded-2xl bg-background px-4 py-2.5 text-base text-foreground/90 leading-snug sm:px-5 sm:py-3 sm:text-lg">
							{trimmedBio}
						</p>
					) : null}

					{viewerId ? (
						<ProfileDiscordActivityLive
							handle={handle}
							initialActivity={discordActivity}
							pollEnabled
						/>
					) : discordActivity ? (
						<ProfileDiscordActivityRow activity={discordActivity} />
					) : null}

					{viewerId ? <ProfileNowListening handle={handle} /> : null}

					<ProfilePatronActions
						isMe={isMe}
						targetUserId={targetUserId}
						handle={handle}
						canCompareTaste={canCompareTaste}
						initialTasteCompareOpen={initialTasteCompareOpen}
					/>

					{/* Showcase slots and saved quotes are film/TV only — hidden on Games. */}
					{/* Spotlight follows the side: film/TV/review slots, or game slots. */}
					<ProfileShowcaseStrip
						handle={handle}
						isMe={isMe}
						items={showcaseItems}
						category={category}
						className="mt-4"
					/>

					{/* Saved quotes are lines from films and shows. */}
					{isGames ? null : (
						<>
							<ProfileSavedQuotesStrip
								handle={handle}
								items={savedQuotesPreview}
								pinnedSaveIds={pinnedQuoteSaveIds}
								isMe={isMe}
								showViewAll={isMe}
							/>
						</>
					)}

					{/* About extras — diary rhythm lives in the streak pill popover */}
					<ProfileAboutCollapsible
						handle={handle}
						bio={null}
						pronouns={pronouns}
						location={location}
						website={website}
						birthdayDisplay={birthdayDisplay}
						hideActivitySignature
						hideMeta
					/>

					{/* Pinned reviews */}
					<ProfilePinnedReviewsStrip rows={categoryPinnedReviews} />
				</div>
			</div>
		</header>
	);
}
