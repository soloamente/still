import type { PlanTierId } from "@still/plans";
import { type CSSProperties, type ReactNode, Suspense } from "react";
import { AppScrollToTop } from "@/components/app/app-scroll-to-top";
import { DetailReturnCapture } from "@/components/app/detail-return-capture";
import { GoToDialogRoot } from "@/components/app/go-to-dialog-root";
import { MobileTabBar } from "@/components/app/mobile-tab-bar";
import { MonthRecapDialogRoot } from "@/components/app/month-recap-dialog-root";
import { PlanPurchaseSuccessDialogRoot } from "@/components/app/plan-purchase-success-dialog-root";
import { SenseSupportCampaignDialogRoot } from "@/components/app/sense-support-campaign-dialog-root";
import { SoftwareGpuDocumentProbe } from "@/components/app/software-gpu-document-probe";
import { WhatsNewDialogRoot } from "@/components/app/whats-new-dialog-root";
import { FeedbackDrawerProvider } from "@/components/feedback/feedback-drawer-provider";
import { GameQuickLogRoot } from "@/components/games/game-quick-log-sheet";
import { CatalogSearchDialogRoot } from "@/components/home/home-sticky-search";
import { PatronMembersLedgerDrawerRoot } from "@/components/home/patron-members-ledger-drawer";
import { PatronWatchLedgerDrawerRoot } from "@/components/home/patron-watch-ledger-drawer";
import { CreateListDrawerRoot } from "@/components/list/create-list-drawer";
import { QuickLogRoot } from "@/components/log/quick-log-sheet";
import { PersonFilmographyDrawerRoot } from "@/components/movie/person-filmography-drawer";
import { CiderLibrarySync } from "@/components/music/cider-library-sync";
import { CiderPlayWatch } from "@/components/music/cider-play-watch";
import { MusicQuickLogRoot } from "@/components/music/music-quick-log-sheet";
import { PreviewPlayerBar } from "@/components/music/preview-player-bar";
import { RecommendBackSheetRoot } from "@/components/recommend/recommend-back-sheet-root";
import { SealedRecommendationDialogRoot } from "@/components/recommend/sealed-recommendation-dialog";
import { InviteEarnDialogRoot } from "@/components/referrals/invite-earn-dialog-root";
import { ReviewComposerRoot } from "@/components/review/review-composer";
import { ReviewDetailRoot } from "@/components/review/review-detail-sheet";
import { RoleChangeDialogRoot } from "@/components/staff/role-change-dialog-root";
import { VAUL_DRAWER_WRAPPER_ATTR } from "@/lib/detail-vaul-drawer";
import { getActiveSenseSupportCampaign } from "@/lib/sense-support-campaign";
import type { StaffRole } from "@/lib/staff-role-labels";

/**
 * Track B — authenticated app chrome (single shell for `(app)` routes).
 *
 * **Navigation:** top chrome is page-owned (`HomeStickyChrome` on lobby pages,
 * per-page top bars elsewhere). On phones (`< md`) a global `MobileTabBar`
 * (Home · Search · ＋Log · Inbox · You) is fixed to the bottom; it is hidden at
 * `md+` where the top chrome is the full navigation. The center ＋Log opens the
 * quick-log sheet; Search opens the catalog dialog; You opens a hub sheet.
 *
 * **Landmarks:** `MobileTabBar` exposes a `navigation`; each route's content
 * owns one `main`. Grain / projector boot are `aria-hidden` where applicable.
 *
 * **Gutters:** horizontal page padding lives only on the inner wrapper below
 * `CinemaSceneCut`; routes that need full-bleed heroes manage their own edge
 * breakout inside `children`. Mobile bottom inset for the bar lives in
 * `packages/ui/src/styles/globals.css` (`#main-content`).
 */
export type AppShellUser = {
	id: string;
	name: string;
	image: string | null;
	handle: string;
	email?: string | null;
	isPro?: boolean;
	avatarIsAnimated?: boolean;
	planTier?: PlanTierId | string | null;
	staffRole?: StaffRole | null;
};

/**
 * Bottom inset under scrollable content — literal must match `#main-content`
 * `padding-bottom` in `packages/ui/src/styles/globals.css` (single source for shell spacing).
 */
export const APP_SHELL_BOTTOM_RESERVE_CSS = "10px";

/** Use on sparse pages (e.g. person detail) to vertically center in the viewport minus the nav. */
export const appShellMainContentMinHeightStyle: CSSProperties = {
	minHeight: `calc(100svh - ${APP_SHELL_BOTTOM_RESERVE_CSS})`,
};

export function AppShell({
	user,
	children,
}: {
	/** `null` = signed-out guest browse (no notifications, invite, or account menu). */
	user: AppShellUser | null;
	children: ReactNode;
}) {
	const supportCampaign = user ? getActiveSenseSupportCampaign() : null;

	return (
		<Suspense fallback={null}>
			<FeedbackDrawerProvider>
				<div
					className="relative flex min-h-svh flex-col bg-background"
					{...{ [VAUL_DRAWER_WRAPPER_ATTR]: "" }}
				>
					<SoftwareGpuDocumentProbe />
					<Suspense fallback={null}>
						<DetailReturnCapture />
					</Suspense>
					{/*
				`min-h-svh` gives `<main>` a definite block axis so `flex-1` children (e.g. `/home`)
				fill the **content** box; bottom padding lives in `globals.css` `#main-content`
				(same literal as `APP_SHELL_BOTTOM_RESERVE_CSS`) so it cannot be lost to RSC style quirks.
			*/}
					<main
						id="main-content"
						className="relative z-[36] flex min-h-svh flex-1 flex-col px-[15px] pt-0"
					>
						{children}
					</main>
					<AppScrollToTop />
					{/* Guests may search films/TV/people — no viewer means lists stay gated. */}
					<CatalogSearchDialogRoot />
					<GoToDialogRoot />
					{/* Quick log / review / list drawers stay mounted; gated actions open the account dialog. */}
					<QuickLogRoot />
					<GameQuickLogRoot />
					<MusicQuickLogRoot />
					<PreviewPlayerBar />
					{user ? (
						<>
							<CiderLibrarySync />
							<CiderPlayWatch />
						</>
					) : null}
					<ReviewComposerRoot />
					<ReviewDetailRoot />
					<PersonFilmographyDrawerRoot />
					<CreateListDrawerRoot />
					<PatronWatchLedgerDrawerRoot />
					<PatronMembersLedgerDrawerRoot />
					{user ? <WhatsNewDialogRoot userId={user.id} /> : null}
					{user && supportCampaign ? (
						<SenseSupportCampaignDialogRoot
							userId={user.id}
							campaign={supportCampaign}
						/>
					) : null}
					{user ? <MonthRecapDialogRoot userId={user.id} /> : null}
					{user ? (
						<Suspense fallback={null}>
							<PlanPurchaseSuccessDialogRoot />
						</Suspense>
					) : null}
					{user ? <RoleChangeDialogRoot /> : null}
					{/* Invite is signed-in only — guests see Sign in in sticky chrome instead. */}
					{user ? <InviteEarnDialogRoot /> : null}
					<RecommendBackSheetRoot senderName={user?.name ?? ""} />
					<SealedRecommendationDialogRoot />
					<MobileTabBar
						user={
							user
								? {
										id: user.id,
										name: user.name,
										image: user.image,
										handle: user.handle,
										email: user.email,
										isPro: user.isPro,
										avatarIsAnimated: user.avatarIsAnimated,
										planTier: user.planTier ?? null,
										staffRole: user.staffRole ?? null,
									}
								: null
						}
					/>
				</div>
			</FeedbackDrawerProvider>
		</Suspense>
	);
}
