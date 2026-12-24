"use client";

import IconBellFilled from "@still/ui/icons/bell-filled";
import { cn } from "@still/ui/lib/utils";
import {
	Award,
	Download,
	Flame,
	Gift,
	type LucideIcon,
	MessageCircle,
	ShieldCheck,
	Trophy,
} from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";

import { CoverImage } from "@/components/music/album-sleeve";
import { PatronPortraitWithAura } from "@/components/profile/patron-portrait-with-aura";
import { BADGE_ARTWORK_IMAGE_CLASS } from "@/lib/badge-artwork";
import {
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
	DETAIL_MOTION_PRESSABLE_CLASS,
} from "@/lib/detail-action-motion";
import { formatTimeAgoLabel } from "@/lib/format";
import { resolveNotificationBadgeIconUrl } from "@/lib/notification-badge-icon";
import {
	type NotificationActor,
	notificationView,
} from "@/lib/notification-view";
import { inferAnimatedFromProfileUrl } from "@/lib/profile-media";
import {
	isTmdbCdnUrl,
	tmdbCorsSrc,
	tmdbCrossOrigin,
	tmdbPosterUrlFromPath,
} from "@/lib/tmdb-poster-url";

/** Inbox row — same fields as `GET /api/notifications`. */
export type NotificationPreviewRow = {
	id: string;
	kind: string;
	title: string;
	body: string | null;
	payload: Record<string, unknown>;
	readAt: string | null;
	createdAt: string;
};

const actionBaseClassName = cn(
	"inline-flex h-9 min-w-0 flex-1 select-none items-center justify-center whitespace-nowrap rounded-full px-3 font-medium text-sm",
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
	"disabled:pointer-events-none disabled:opacity-45",
	DETAIL_MOTION_PRESSABLE_CLASS,
);

export const notificationPrimaryActionClassName = cn(
	actionBaseClassName,
	"bg-foreground text-background",
);

export const notificationSecondaryActionClassName = cn(
	actionBaseClassName,
	"bg-background text-foreground",
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
);

/** Kinds with no person, poster or badge art to show. */
function iconForKind(kind: string): LucideIcon | null {
	if (kind === "staff.role_changed") return ShieldCheck;
	if (kind === "achievement.unlocked") return Flame;
	if (kind === "import.completed") return Download;
	if (kind === "recommendation.received") return Gift;
	if (kind.startsWith("badge.")) return Award;
	if (kind.startsWith("chat.") || kind.startsWith("feedback.")) {
		return MessageCircle;
	}
	if (kind.includes("challenge")) return Trophy;
	return null;
}

function Portrait({
	actor,
	size,
	className,
}: {
	actor: NotificationActor;
	size: number;
	className?: string;
}) {
	return (
		<span
			className={cn("relative isolate block shrink-0 rounded-full", className)}
			style={{ width: size, height: size }}
		>
			<PatronPortraitWithAura
				handle={actor.handle}
				avatarUrl={actor.image}
				name={actor.displayName}
				width={size}
				height={size}
				className="size-full rounded-full"
				isAnimated={inferAnimatedFromProfileUrl(
					actor.image,
					actor.avatarIsAnimated,
				)}
				planTier={actor.planTier}
				staffRole={actor.staffRole}
			/>
		</span>
	);
}

function Poster({ path, className }: { path: string; className: string }) {
	const url = tmdbPosterUrlFromPath(path, "w185");
	if (!url) return null;
	return (
		<span
			className={cn(
				"relative block aspect-2/3 shrink-0 overflow-hidden bg-background",
				className,
			)}
		>
			<Image
				src={tmdbCorsSrc(url)}
				alt=""
				fill
				sizes="72px"
				className="object-cover"
				unoptimized={isTmdbCdnUrl(url)}
				crossOrigin={tmdbCrossOrigin(url)}
			/>
		</span>
	);
}

function KindMark({ row }: { row: NotificationPreviewRow }) {
	const badgeArtUrl =
		row.kind === "badge.awarded"
			? resolveNotificationBadgeIconUrl(row.payload)
			: null;
	if (badgeArtUrl) {
		return (
			<span className="flex h-14 w-12 shrink-0 items-center justify-center">
				<Image
					src={badgeArtUrl}
					alt=""
					width={48}
					height={56}
					unoptimized
					className={BADGE_ARTWORK_IMAGE_CLASS}
				/>
			</span>
		);
	}
	const Icon = iconForKind(row.kind);
	return (
		<span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-background text-foreground">
			{Icon ? (
				<Icon className="size-5" aria-hidden />
			) : (
				<IconBellFilled className="size-5" aria-hidden />
			)}
		</span>
	);
}

/**
 * One row of the notifications popup. A person's portrait
 * or a title's poster leads; `actions` sit underneath at full width.
 */
export function NotificationRow({
	row,
	onOpen,
	actions,
	trailing,
}: {
	row: NotificationPreviewRow;
	/** Leave out when the row can only be answered with its buttons. */
	onOpen?: (row: NotificationPreviewRow) => void;
	actions?: ReactNode;
	/** Closes the line, where a person row shows its poster. */
	trailing?: ReactNode;
}) {
	const view = notificationView(row);
	const isTitle = view.layout === "title";
	const time = formatTimeAgoLabel(row.createdAt);

	const headline = (
		<>
			{view.lead ? <strong>{view.lead} </strong> : null}
			{view.headline}
			{view.subject ? <strong> {view.subject}</strong> : null}
		</>
	);
	const headlineClassName = cn(
		"block text-pretty text-left text-base text-foreground leading-snug [&_strong]:font-semibold",
		(isTitle || view.eyebrow) && "line-clamp-3 font-semibold",
	);

	return (
		<article
			className={cn(
				"relative flex flex-col gap-3 rounded-[1.75rem] p-3",
				onOpen &&
					"transition-colors duration-200 ease-out has-[[data-row-open]:focus-visible]:bg-background/60 motion-reduce:transition-none [@media(hover:hover)]:hover:bg-background/60",
			)}
		>
			<div className="flex items-center gap-3">
				{view.coverUrl ? (
					<span className="size-16 shrink-0 overflow-hidden rounded-xl">
						<CoverImage coverUrl={view.coverUrl} size={250} />
					</span>
				) : isTitle && view.posterPath ? (
					<span className="relative shrink-0">
						<Poster path={view.posterPath} className="w-16 rounded-xl" />
						{view.actor ? (
							<Portrait
								actor={view.actor}
								size={28}
								className="absolute -right-1.5 -bottom-1.5"
							/>
						) : null}
					</span>
				) : view.actor ? (
					<Portrait actor={view.actor} size={44} />
				) : (
					<KindMark row={row} />
				)}

				<div className="min-w-0 flex-1">
					{view.eyebrow ? (
						<p className="mb-0.5 truncate text-muted-foreground text-sm">
							{view.eyebrow}
						</p>
					) : null}
					{onOpen ? (
						<button
							type="button"
							data-row-open
							className="block w-full outline-none after:absolute after:inset-0 after:rounded-[1.75rem] focus-visible:underline"
							onClick={() => onOpen(row)}
						>
							<span className={headlineClassName}>{headline}</span>
						</button>
					) : (
						<p className={headlineClassName}>{headline}</p>
					)}
					{view.detail ? (
						<p className="mt-0.5 line-clamp-2 text-pretty text-muted-foreground text-sm leading-snug">
							{view.detail}
						</p>
					) : null}
					<p className="mt-1 text-muted-foreground text-xs tabular-nums">
						{time}
					</p>
				</div>

				{!isTitle && view.posterPath ? (
					<Poster path={view.posterPath} className="w-10 rounded-lg" />
				) : null}
				{trailing}
			</div>
			{actions ? <div className="relative z-10">{actions}</div> : null}
		</article>
	);
}
