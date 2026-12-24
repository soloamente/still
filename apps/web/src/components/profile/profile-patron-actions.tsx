"use client";

import { UserCheckGlyph18 } from "@still/ui/icons/nucleo-ui/UserCheckGlyph18";
import { UserPlusGlyph18 } from "@still/ui/icons/nucleo-ui/UserPlusGlyph18";
import { UserXmarkGlyph18 } from "@still/ui/icons/nucleo-ui/UserXmarkGlyph18";
import { cn } from "@still/ui/lib/utils";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import {
	DetailMotionButton,
	DetailMotionLink,
} from "@/components/movie/detail-motion-pressable";
import { PlanFeatureGate } from "@/components/plans/plan-feature-gate";
import { usePatronEntitlementsOptional } from "@/components/plans/use-patron-entitlements";
import { PROFILE_HEADER_PILL_PRESS_CLASS } from "@/components/profile/profile-stat-cell";
import { TasteOverlapDialog } from "@/components/profile/taste-overlap-dialog";
import { RollingLabel } from "@/components/ui/rolling-label";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { DETAIL_MOTION_PRESSABLE_CLASS } from "@/lib/detail-action-motion";
import { profileTasteCompareFromSearch } from "@/lib/notification-href";
import { trackSenseProductEvent } from "@/lib/sense-product-analytics";
import { toast } from "@/lib/toast";

/** Secondary pill on `bg-card` — matches profile stat pills under the banner. */
const secondaryPill = cn(
	"inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-background px-5 py-3 font-semibold text-foreground text-sm sm:text-base",
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
	"disabled:pointer-events-none disabled:opacity-45",
	PROFILE_HEADER_PILL_PRESS_CLASS,
	DETAIL_MOTION_PRESSABLE_CLASS,
);

/** Primary pill — same inverted treatment as movie detail “Add to Watched”. */
const primaryPill = cn(
	"inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-foreground px-5 py-3 font-semibold text-background text-sm sm:text-base",
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
	"disabled:pointer-events-none disabled:opacity-45",
	DETAIL_MOTION_PRESSABLE_CLASS,
);

/** Profile header CTAs — movie detail pill styling (no shadows, flat surfaces). */
export function ProfilePatronActions({
	isMe,
	targetUserId,
	handle,
	canCompareTaste,
	initialTasteCompareOpen = false,
}: {
	isMe: boolean;
	targetUserId: string;
	handle: string;
	/** Signed-in viewer viewing someone else's profile. */
	canCompareTaste?: boolean;
	/** Deep link from taste challenge notification (`?tasteCompare=1`). */
	initialTasteCompareOpen?: boolean;
}) {
	if (isMe) {
		return (
			<div className="mt-4 flex flex-wrap justify-center gap-2">
				<DetailMotionButton
					type="button"
					className={secondaryPill}
					onClick={async () => {
						const url = `${window.location.origin}/og/taste/${encodeURIComponent(handle)}`;
						try {
							await navigator.clipboard.writeText(url);
							trackSenseProductEvent("taste_card.shared", { handle });
							toast.success("Taste card link copied");
						} catch {
							toast.error("Couldn't copy link");
						}
					}}
				>
					Share taste card
				</DetailMotionButton>
				<DetailMotionLink href="/me/settings/profile" className={primaryPill}>
					Edit profile
				</DetailMotionLink>
			</div>
		);
	}

	return (
		<ProfileOtherPatronActions
			targetUserId={targetUserId}
			handle={handle}
			canCompareTaste={canCompareTaste}
			initialTasteCompareOpen={initialTasteCompareOpen}
		/>
	);
}

function ProfileOtherPatronActions({
	targetUserId,
	handle,
	canCompareTaste,
	initialTasteCompareOpen,
}: {
	targetUserId: string;
	handle: string;
	canCompareTaste?: boolean;
	initialTasteCompareOpen?: boolean;
}) {
	const [compareOpen, setCompareOpen] = useState(
		Boolean(initialTasteCompareOpen),
	);
	// Public-share profile surfaces can render this component outside the signed-in
	// app shell provider tree, so we must gracefully handle missing entitlements.
	const entitlements = usePatronEntitlementsOptional();
	const canUseTasteOverlap = Boolean(
		canCompareTaste && entitlements?.hasFeature("taste_overlap"),
	);

	useEffect(() => {
		if (!canUseTasteOverlap) return;
		if (initialTasteCompareOpen) {
			setCompareOpen(true);
			return;
		}
		// Client navigation (e.g. notification bell) may not remount the server page.
		if (profileTasteCompareFromSearch(window.location.search)) {
			setCompareOpen(true);
			const url = new URL(window.location.href);
			url.searchParams.delete("tasteCompare");
			const next =
				url.pathname +
				(url.searchParams.toString() ? `?${url.searchParams}` : "");
			window.history.replaceState({}, "", next);
		}
	}, [canUseTasteOverlap, initialTasteCompareOpen]);

	return (
		<>
			<div className="mt-4 flex flex-wrap justify-center gap-2">
				<ProfileFollowAction targetUserId={targetUserId} />
				{canCompareTaste ? (
					canUseTasteOverlap ? (
						<DetailMotionButton
							type="button"
							className={secondaryPill}
							onClick={() => setCompareOpen(true)}
						>
							Compare taste
						</DetailMotionButton>
					) : entitlements ? (
						<div className="max-w-xs">
							<PlanFeatureGate featureKey="taste_overlap">
								<span className="sr-only">Compare taste</span>
							</PlanFeatureGate>
						</div>
					) : null
				) : null}
			</div>
			{canUseTasteOverlap ? (
				<TasteOverlapDialog
					open={compareOpen}
					onOpenChange={setCompareOpen}
					targetHandle={handle}
				/>
			) : null}
		</>
	);
}

function ProfileFollowAction({ targetUserId }: { targetUserId: string }) {
	const router = useRouter();
	const { data: session } = authClient.useSession();
	const signedIn = Boolean(session?.user);
	const [following, setFollowing] = useState<boolean | null>(null);
	const [busy, setBusy] = useState(false);
	const [isHovered, setIsHovered] = useState(false);
	// Offers Unfollow only on a second visit, not right after you follow.
	const [canWarn, setCanWarn] = useState(true);

	useEffect(() => {
		// Guests never follow — skip the check so we do not surface a failed GET as unfollowed.
		if (!signedIn) {
			setFollowing(false);
			return;
		}
		let cancelled = false;
		api.api.follows
			.check({ userId: targetUserId })
			.get()
			.then((res) => {
				if (cancelled) return;
				const data = res.data as { following?: boolean } | null;
				setFollowing(Boolean(data?.following));
			})
			.catch(() => {
				if (!cancelled) setFollowing(false);
			});
		return () => {
			cancelled = true;
		};
	}, [signedIn, targetUserId]);

	async function toggle() {
		// Public profiles stay browseable; Follow opens the shared account dialog.
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		if (busy) return;
		setBusy(true);
		setCanWarn(false);
		try {
			if (following) {
				const res = await api.api.follows({ userId: targetUserId }).delete();
				if (res.error) throw res.error;
				setFollowing(false);
			} else {
				const res = await api.api.follows({ userId: targetUserId }).post();
				if (res.error) throw res.error;
				setFollowing(true);
			}
			// Reconcile the SSR'd follower count (and any other server-derived
			// stats) so the number reflects the toggle instead of going stale.
			router.refresh();
		} catch (err) {
			console.error(err);
			toast.failed(following ? "Couldn't unfollow" : "Couldn't follow", () =>
				toggle(),
			);
		} finally {
			setBusy(false);
		}
	}

	if (following === null) {
		return (
			<DetailMotionButton
				type="button"
				disabled
				className={cn(secondaryPill, "opacity-60")}
			>
				Loading
			</DetailMotionButton>
		);
	}

	const isWarning = following && isHovered && canWarn;
	return (
		<DetailMotionButton
			type="button"
			aria-busy={busy}
			onClick={toggle}
			onPointerEnter={(event) => setIsHovered(event.pointerType === "mouse")}
			onPointerLeave={() => {
				setIsHovered(false);
				setCanWarn(true);
			}}
			className={cn(
				following ? secondaryPill : primaryPill,
				isWarning && "text-destructive",
			)}
		>
			<RollingLabel
				text={isWarning ? "Unfollow" : following ? "Following" : "Follow"}
				icon={
					isWarning
						? UserXmarkGlyph18
						: following
							? UserCheckGlyph18
							: UserPlusGlyph18
				}
			/>
		</DetailMotionButton>
	);
}
