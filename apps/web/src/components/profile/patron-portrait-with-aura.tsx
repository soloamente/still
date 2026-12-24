"use client";

import type { PlanTierId } from "@still/plans";
import { cn } from "@still/ui/lib/utils";

import { AvatarAura } from "@/components/profile/avatar-aura/avatar-aura";
import {
	PatronOnlineDot,
	type PatronPresenceDotState,
	resolvePatronOnlineDotSize,
} from "@/components/profile/patron-online-dot";
import {
	PatronPortraitAvatar,
	type PatronPortraitAvatarProps,
} from "@/components/profile/patron-portrait-avatar";
import { PresenceStatusPicker } from "@/components/profile/presence-status-picker";
import {
	usePatronPresenceState,
	useViewerHandleForPresence,
} from "@/components/realtime/patron-online-provider";
import { isCircularPatronPortraitClass } from "@/lib/diary-metal-tier";
import { formatPatronPresenceDotLabel } from "@/lib/listing-presence-copy";
import { useOwnPresence } from "@/lib/own-presence";
import { normalizePatronOnlineHandle } from "@/lib/patron-online-presence";

import type { StaffRole } from "@/lib/staff-role-labels";

/** From this size the box corner sits visibly off the circle, so the dot moves in. */
const LARGE_PORTRAIT_PX = 96;
const LARGE_PORTRAIT_DOT_CLASS = "right-[8%] bottom-[8%]";

export type PatronPortraitWithAuraProps = PatronPortraitAvatarProps & {
	planTier?: PlanTierId | string | null;
	/** Staff rank — when set, shows the staff ring instead of the plan ring. */
	staffRole?: StaffRole | string | null;
	/** When false, skip the global online-now badge (e.g. decorative placeholders). */
	showOnlineStatus?: boolean;
	/**
	 * Listing snapshot state — when provided, renders the dot from server data
	 * instead of the global batch online lookup.
	 */
	presenceState?: PatronPresenceDotState | null;
	/**
	 * Lets people change their status from their own dot. Other people's dots stay
	 * plain. Never set it on a portrait inside a button or link.
	 */
	presencePicker?: "start" | "center";
};

/**
 * Patron portrait with a thin plan or staff ring (`AvatarAura`) and an online dot.
 */
export function PatronPortraitWithAura({
	planTier,
	staffRole,
	className,
	width = 72,
	height = 72,
	showOnlineStatus = true,
	presenceState: presenceStateProp,
	presencePicker,
	handle,
	style,
	...avatarProps
}: PatronPortraitWithAuraProps) {
	const contextViewerHandle = useViewerHandleForPresence();
	const own = useOwnPresence();
	// The phone account sheet sits outside the presence provider.
	const viewerHandle =
		contextViewerHandle ?? (presencePicker ? own.handle : null);
	const circularPortrait = isCircularPatronPortraitClass(className);
	const fillsParent = Boolean(className?.includes("size-full"));
	const useGlobalPresence = showOnlineStatus && presenceStateProp === undefined;
	const globalPresenceState = usePatronPresenceState(
		useGlobalPresence ? handle : undefined,
		useGlobalPresence,
	);

	const normalizedHandle = handle?.trim() ?? "";
	const isViewerSelf =
		normalizedHandle.length > 0 &&
		Boolean(viewerHandle) &&
		normalizePatronOnlineHandle(normalizedHandle) === viewerHandle;

	const isDotHidden = !showOnlineStatus || presenceStateProp === null;
	// Your own dot never waits for a title page's snapshot to catch up.
	const ownDotState = isViewerSelf && own.handle ? own.state : null;
	const resolvedPresenceState: PatronPresenceDotState | null = isDotHidden
		? null
		: (ownDotState ?? presenceStateProp ?? globalPresenceState);

	const dotLabel =
		resolvedPresenceState && handle
			? formatPatronPresenceDotLabel(handle, resolvedPresenceState, {
					perspective: isViewerSelf ? "self" : "other",
				})
			: "";

	const dotClassName =
		circularPortrait && width >= LARGE_PORTRAIT_PX
			? LARGE_PORTRAIT_DOT_CLASS
			: undefined;

	const portraitShapeClassName = circularPortrait
		? "rounded-full"
		: "rounded-[inherit]";

	const portrait = (
		<span
			className={cn(
				"relative size-full overflow-hidden",
				portraitShapeClassName,
			)}
		>
			<PatronPortraitAvatar
				handle={handle}
				{...avatarProps}
				className={cn("size-full object-cover", portraitShapeClassName)}
				width={width}
				height={height}
			/>
		</span>
	);

	return (
		<span
			className={cn(
				"relative inline-flex shrink-0 overflow-visible",
				fillsParent && "size-full",
				className,
			)}
			style={style ?? (fillsParent ? undefined : { width, height })}
		>
			{circularPortrait ? (
				<AvatarAura planTier={planTier} staffRole={staffRole}>
					{portrait}
				</AvatarAura>
			) : (
				portrait
			)}
			{presencePicker && ownDotState && !isDotHidden ? (
				<PresenceStatusPicker
					align={presencePicker}
					size={width >= 56 ? "lg" : "md"}
					className={dotClassName}
				/>
			) : (
				<PatronOnlineDot
					presenceState={resolvedPresenceState}
					label={dotLabel}
					size={resolvePatronOnlineDotSize(width)}
					className={dotClassName}
				/>
			)}
		</span>
	);
}
