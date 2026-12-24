import { notFound, redirect } from "next/navigation";

import { ContentPrivatePageShell } from "@/components/content/content-private-page-shell";
import { ProfilePatronLobbyShell } from "@/components/profile/profile-patron-lobby-shell";
import type {
	ProfileEarnedBadge,
	ProfileUnlockedAchievement,
} from "@/components/profile/profile-patron-milestones";
import type { ProfileReviewRow } from "@/components/profile/profile-reviews-panel";
import { ProfileTabIcon } from "@/components/profile/profile-tab-icon";
import type { ProfileSocialTabId } from "@/components/profile/profile-tab-toolbar";
import { authServer } from "@/lib/auth-server";
import { pickProfileShowcaseBadges } from "@/lib/badge-prestige";
import type { CinemaCardData } from "@/lib/cinema-card/levels";
import type { DiaryMetalTier } from "@/lib/diary-metal-tier";
import { fetchProfileDetailServer } from "@/lib/fetch-profile-detail-server";
import type { ProfileDiscordActivity } from "@/lib/fetch-profile-discord-activity-client";
import { fetchProfileDiscordActivityServer } from "@/lib/fetch-profile-discord-activity-server";
import { fetchProfileFilmographyServer } from "@/lib/fetch-profile-filmography-server";
import { fetchProfilePinnedQuotesPreview } from "@/lib/fetch-profile-pinned-quotes-server";
import { toListBoardRow } from "@/lib/list-board-row";
import {
	OG_DEFAULT_PATH,
	ogImageMetadataFields,
	ogTastePath,
} from "@/lib/og/og-image-metadata";
import { readProfileBannerFramePref } from "@/lib/profile-appearance";
import {
	buildProfileLobbyHref,
	parseProfileLobbyFavorites,
	parseProfileLobbyOrder,
	parseProfileLobbyVenue,
} from "@/lib/profile-lobby-order";
import { inferAnimatedFromProfileUrl } from "@/lib/profile-media";
import {
	filterPinnedQuoteLobbyItems,
	normalizePinnedQuoteSaveIds,
} from "@/lib/profile-pinned-quotes";
import {
	readAvatarIsAnimatedPref,
	readBannerIsAnimatedPref,
	readCatalogMonochromePeersOnHoverPref,
	readProfilePortraitGrayscaleUntilHoverPref,
} from "@/lib/profile-preferences";
import {
	type ProfileShowcaseTile,
	parseProfileShowcaseResolved,
} from "@/lib/profile-showcase";
import { parseTasteSignatureJson } from "@/lib/sense-taste-signature";

export async function generateMetadata({
	params,
}: {
	params: Promise<{ handle: string }>;
}) {
	const { handle } = await params;
	const normalized = handle.toLowerCase();
	const title = `@${normalized}`;

	try {
		const res = await fetchProfileDetailServer(normalized);
		if (res.status === "private") {
			return {
				title,
				robots: { index: false, follow: false },
				...ogImageMetadataFields(OG_DEFAULT_PATH, title),
			};
		}
		if (res.status !== "ok") {
			return {
				title,
				...ogImageMetadataFields(OG_DEFAULT_PATH, title),
			};
		}
		const data = res.data as {
			profile?: { displayName?: string; isPrivate?: boolean };
			user?: { name?: string | null };
		};
		const displayName = data?.profile?.displayName ?? data?.user?.name ?? title;

		return {
			title,
			...ogImageMetadataFields(ogTastePath(normalized), displayName),
		};
	} catch {
		return {
			title,
			...ogImageMetadataFields(ogTastePath(normalized), title),
		};
	}
}

type ProfileData = {
	user: { id: string; name: string | null; image: string | null };
	profile: {
		handle: string;
		displayName: string;
		bio: string | null;
		pronouns: string | null;
		location: string | null;
		website: string | null;
		bannerUrl: string | null;
		birthdayDisplay?: string;
		accentColor: string | null;
		preferences?: Record<string, unknown> | null;
		isPrivate: boolean;
		tasteSignature?: unknown;
		diaryMetalTier?: DiaryMetalTier | null;
		planTier?: import("@still/plans").PlanTierId | string | null;
		staffRole?: import("@/lib/staff-role-labels").StaffRole | null;
		pinnedQuoteSaveIds?: unknown;
	};
	stats: { followers: number; following: number };
	capabilities?: { activitySignature?: boolean };
	creator?: { isCurator: boolean; headline: string | null };
	isFollowing: boolean;
	filmographyCounts: {
		movies: number;
		tv: number;
		likedMovies: number;
		likedTv: number;
		reviews: number;
	};
	personFavoritesCount?: number;
	pinnedReviews: ProfileReviewRow[];
	showcaseResolved?: { items: ProfileShowcaseTile[] };
	lists: {
		id: string;
		title: string;
		itemsCount: number;
		likesCount: number;
		coverMovieIds: number[];
		coverPosterPaths: (string | null)[];
		updatedAt: string;
		isPublic: boolean;
		description: string | null;
	}[];
	/** Public game lists — profile **Games** category. */
	gameLists?: unknown[];
	gameCounts?: { games: number; reviews: number };
	pinnedBadges: { badgeId: string; awardedAt: string }[];
	earnedBadges: ProfileEarnedBadge[];
	unlockedAchievements: ProfileUnlockedAchievement[];
	cinemaCard?: CinemaCardData | null;
};

const PROFILE_TOOLBAR_SOCIAL_ORDER: ProfileSocialTabId[] = [
	"lists",
	"favorites",
	"reviews",
];

export default async function ProfilePage({
	params,
	searchParams,
}: {
	params: Promise<{ handle: string }>;
	searchParams: Promise<{
		tab?: string;
		order?: string;
		favorites?: string;
		venue?: string;
		/** Opens taste overlap sheet — used by taste challenge notifications. */
		tasteCompare?: string;
	}>;
}) {
	const { handle } = await params;
	const sp = await searchParams;
	const session = await authServer();
	const res = await fetchProfileDetailServer(handle);
	if (res.status === "private") {
		return (
			<ContentPrivatePageShell
				kind={res.kind}
				sharePath={`/profile/${handle.toLowerCase()}`}
			/>
		);
	}
	if (res.status !== "ok") notFound();
	const data = res.data as ProfileData;
	const { profile, user, stats } = data;
	const isMe = session?.user.id === user.id;

	// Badges + achievements are folded into the profile payload above, so the
	// page renders from a single server round trip instead of chaining calls.
	const earnedBadges = pickProfileShowcaseBadges(
		(data.earnedBadges ?? []).filter(
			(row): row is ProfileEarnedBadge => row.badge != null,
		),
		8,
	);
	const unlockedAchievements = (data.unlockedAchievements ?? [])
		.filter((row): row is ProfileUnlockedAchievement => row.achievement != null)
		.slice(0, 8);

	const lobbyOrder = parseProfileLobbyOrder(sp.order);
	const lobbyVenue = parseProfileLobbyVenue(sp.venue);
	const counts = data.filmographyCounts;

	// favorites tab → ledger redirect (now off counts).
	if (sp.tab?.toLowerCase() === "favorites") {
		const ledgerTab =
			counts.likedMovies > 0 || counts.tv === 0 ? "movies" : "tv";
		redirect(
			buildProfileLobbyHref({
				handle: profile.handle,
				tab: ledgerTab,
				order: lobbyOrder,
				venue: lobbyVenue,
				favoritesOnly: true,
			}),
		);
	}

	const favoritesOnly = parseProfileLobbyFavorites(sp.favorites);
	const activeMedia: "movie" | "tv" =
		sp.tab?.toLowerCase() === "tv"
			? "tv"
			: sp.tab?.toLowerCase() === "movies"
				? "movie"
				: counts.movies > 0
					? "movie"
					: counts.tv > 0
						? "tv"
						: "movie";
	const orderToken: "latest" | "earliest" | "title" =
		lobbyOrder === "earliest_seen"
			? "earliest"
			: lobbyOrder === "title_az"
				? "title"
				: "latest";

	const [filmographyPage1, discordActivityPayload] = await Promise.all([
		fetchProfileFilmographyServer(profile.handle, {
			media: activeMedia,
			order: orderToken,
			venue: lobbyVenue,
			favorites: favoritesOnly,
		}),
		fetchProfileDiscordActivityServer(profile.handle),
	]);

	const discordActivity: ProfileDiscordActivity | null =
		discordActivityPayload.visible === true
			? discordActivityPayload.activity
			: null;

	const pinnedQuoteSaveIds = normalizePinnedQuoteSaveIds(
		profile.pinnedQuoteSaveIds,
	);
	const savedQuotesPreviewPage =
		pinnedQuoteSaveIds.length === 0
			? { items: [], page: 1, limit: 3, hasMore: false }
			: await fetchProfilePinnedQuotesPreview({
					handle: profile.handle,
					limit: 3,
				});
	const savedQuotesPreview = filterPinnedQuoteLobbyItems(
		savedQuotesPreviewPage.items,
		pinnedQuoteSaveIds,
	);

	const socialTabs = PROFILE_TOOLBAR_SOCIAL_ORDER.filter((sec) => {
		if (sec === "favorites") return counts.likedMovies + counts.likedTv > 0;
		if (sec === "reviews")
			return counts.reviews > 0 || (data.pinnedReviews?.length ?? 0) > 0;
		if (sec === "lists") return data.lists.length > 0;
		return false;
	});

	// When viewing your own profile the payload already carries your prefs, so
	// skip the extra /profiles/me round trip that previously ran here.
	const viewerPrefs: Record<string, unknown> | null = isMe
		? (profile.preferences ?? null)
		: null;
	const monochromePeersOnHover =
		readCatalogMonochromePeersOnHoverPref(viewerPrefs);
	const tasteSignature = parseTasteSignatureJson(profile.tasteSignature);
	const canCompareTaste = Boolean(session?.user.id && !isMe);
	const initialTasteCompareOpen =
		canCompareTaste && (sp.tasteCompare === "1" || sp.tasteCompare === "true");
	const bannerFrame = readProfileBannerFramePref(profile.preferences ?? null);
	const avatarUrl = user.image;
	const bannerUrl = profile.bannerUrl;
	const avatarFlag = readAvatarIsAnimatedPref(profile.preferences);
	const bannerFlag = readBannerIsAnimatedPref(profile.preferences);
	const avatarIsAnimated = inferAnimatedFromProfileUrl(avatarUrl, avatarFlag);
	const bannerIsAnimated = inferAnimatedFromProfileUrl(bannerUrl, bannerFlag);
	const profilePortraitGrayscaleUntilHover =
		readProfilePortraitGrayscaleUntilHoverPref(profile.preferences);
	const showcaseItems = parseProfileShowcaseResolved(
		data.showcaseResolved,
	).items;

	return (
		<>
			<ProfileTabIcon handle={profile.handle} hasImage={Boolean(avatarUrl)} />
			<ProfilePatronLobbyShell
				handle={profile.handle}
				displayName={profile.displayName}
				pronouns={profile.pronouns}
				bio={profile.bio}
				avatarUrl={avatarUrl}
				stats={stats}
				location={profile.location}
				website={profile.website}
				birthdayDisplay={profile.birthdayDisplay ?? null}
				isMe={isMe}
				targetUserId={user.id}
				viewerId={session?.user.id ?? null}
				bannerUrl={bannerUrl}
				bannerFrame={bannerFrame}
				accentColor={profile.accentColor}
				seeds={filmographyPage1.seeds}
				totalPages={filmographyPage1.totalPages}
				totalResults={filmographyPage1.totalResults}
				venueCounts={filmographyPage1.venueCounts}
				filmographyCounts={counts}
				personFavoritesCount={data.personFavoritesCount ?? 0}
				pinnedReviews={data.pinnedReviews ?? []}
				showcaseItems={showcaseItems}
				savedQuotesPreview={savedQuotesPreview}
				pinnedQuoteSaveIds={pinnedQuoteSaveIds}
				lists={data.lists.map((l) => toListBoardRow(l))}
				gameLists={(data.gameLists ?? []).map((l) => toListBoardRow(l))}
				gameCounts={data.gameCounts ?? { games: 0, reviews: 0 }}
				socialTabs={socialTabs}
				earnedBadges={earnedBadges}
				unlockedAchievements={unlockedAchievements}
				cinemaCard={data.cinemaCard ?? null}
				monochromePeersOnHover={monochromePeersOnHover}
				tasteSignature={tasteSignature}
				canCompareTaste={canCompareTaste}
				initialTasteCompareOpen={initialTasteCompareOpen}
				curatorHeadline={data.creator?.headline ?? null}
				avatarIsAnimated={avatarIsAnimated}
				bannerIsAnimated={bannerIsAnimated}
				profilePortraitGrayscaleUntilHover={profilePortraitGrayscaleUntilHover}
				planTier={profile.planTier ?? null}
				staffRole={profile.staffRole ?? null}
				activitySignatureEnabled={data.capabilities?.activitySignature ?? false}
				discordActivity={discordActivity}
			/>
		</>
	);
}
