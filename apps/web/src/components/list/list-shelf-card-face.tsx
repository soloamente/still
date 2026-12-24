"use client";

import IconListPlay from "@still/ui/icons/list-play";
import { HeartGlyph18 } from "@still/ui/icons/nucleo-ui/HeartGlyph18";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import type { CSSProperties } from "react";
import { PatronPortraitAvatar } from "@/components/profile/patron-portrait-avatar";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/**
 * Figma "Lists" card (Saved, node 3449:5346): 400 × 357 tile, 26px radius, `#252525`
 * on a `#1c1c1c` canvas, 30/75px padding with the title at the bottom, and a
 * poster rail along the top. Sizes below are those pixels over a 400px-wide card,
 * in container units (`cqw`), so the card keeps its proportions at any width.
 */
const SHELF_SURFACE_CLASSNAME =
	"bg-[color-mix(in_oklab,var(--card),var(--foreground)_4%)]";

const SHELF_RAIL_MASK =
	"linear-gradient(to right, transparent 0%, black 18%, black 82%, transparent 100%), linear-gradient(to bottom, black 58%, transparent 100%)";

/** Posters fade out at both card edges and toward the title below. */
const SHELF_RAIL_MASK_STYLE: CSSProperties = {
	maskImage: SHELF_RAIL_MASK,
	maskComposite: "intersect",
	WebkitMaskImage: SHELF_RAIL_MASK,
	WebkitMaskComposite: "source-in",
};

/** Curator shown under the card (Community). */
export type ListShelfCardByline = {
	name: string;
	handle: string;
	avatarUrl: string | null | undefined;
};

/** Enough posters to spill past both faded edges on a 400px card. */
const SHELF_RAIL_MAX_POSTERS = 6;

/**
 * Shelf list card — a centred row of the list's posters, cropped and faded at both
 * edges, with the list title (or a premium wordmark) underneath. Purely visual:
 * `ListLobbyPoster` owns the link, radial actions, and dialogs.
 */
export function ListShelfCardFace({
	title,
	wordmarkUrl,
	metaLine,
	railPosterUrls,
	likesCount,
	isPublic,
	isSharedList,
	ownerHandle,
	priority = false,
	byline,
}: {
	title: string;
	/** Premium title art — replaces the text title when set. */
	wordmarkUrl?: string | null;
	metaLine: string;
	railPosterUrls: readonly string[];
	likesCount: number;
	isPublic: boolean;
	isSharedList: boolean;
	ownerHandle?: string | null;
	priority?: boolean;
	/**
	 * Community: the curator's portrait, name and @handle under the card. The
	 * title (or wordmark) stays inside the card, like `/lists`.
	 */
	byline?: ListShelfCardByline;
}) {
	const posters = railPosterUrls.slice(0, SHELF_RAIL_MAX_POSTERS);
	const srMeta = [
		metaLine,
		likesCount > 0 ? `${likesCount} likes` : null,
		isSharedList ? `Shared${ownerHandle ? ` by @${ownerHandle}` : ""}` : null,
		!isPublic && !isSharedList ? "Private" : null,
	]
		.filter(Boolean)
		.join(" · ");

	const card = (
		<div className="@container w-full">
			<div
				className={cn(
					"relative flex aspect-[400/357] w-full flex-col items-center justify-end overflow-hidden rounded-[6.5cqw] px-[10cqw] py-[6cqw]",
					SHELF_SURFACE_CLASSNAME,
				)}
			>
				<div
					className="pointer-events-none absolute inset-x-0 top-[6.5cqw] h-[43.5cqw]"
					style={SHELF_RAIL_MASK_STYLE}
					aria-hidden
				>
					{posters.length > 0 ? (
						<div className="flex h-full items-start justify-center gap-[3.5cqw] transition-transform duration-500 ease-out group-hover/shelf:-translate-x-[3cqw] motion-reduce:transition-none">
							{posters.map((url, index) => (
								<div
									key={url}
									className="relative aspect-2/3 h-full shrink-0 overflow-hidden rounded-[6cqw] bg-background"
								>
									<Image
										src={url}
										alt=""
										fill
										sizes="(min-width: 640px) 140px, 30vw"
										className="object-cover"
										priority={priority && index < 2}
										// Proxy covers, TMDb, and other absolute hosts skip the optimizer.
										unoptimized={url.startsWith("http")}
									/>
								</div>
							))}
						</div>
					) : (
						<div className="grid h-full place-items-center">
							<span className="grid size-[14cqw] place-items-center rounded-full bg-background text-muted-foreground">
								<IconListPlay className="size-[6cqw]" aria-hidden />
							</span>
						</div>
					)}
				</div>

				<div className="relative z-10 flex h-[27cqw] w-full items-center justify-center">
					{wordmarkUrl ? (
						// biome-ignore lint/performance/noImgElement: proxied private asset, any aspect ratio
						<img
							src={tmdbCorsSrc(wordmarkUrl)}
							crossOrigin={tmdbCrossOrigin(wordmarkUrl)}
							alt={title}
							className="max-h-full max-w-full object-contain"
							loading={priority ? "eager" : "lazy"}
							decoding="async"
						/>
					) : (
						<p className="line-clamp-2 text-balance text-center font-semibold text-[8.5cqw] text-foreground leading-[1.02] tracking-tight">
							{title}
						</p>
					)}
				</div>
				<span className="sr-only">{srMeta}</span>
			</div>
		</div>
	);

	if (!byline) return card;

	return (
		<div className="flex w-full flex-col gap-3">
			{card}
			<ListShelfCuratorRow
				byline={byline}
				metaLine={metaLine}
				likesCount={likesCount}
			/>
		</div>
	);
}

function ListShelfCuratorRow({
	byline,
	metaLine,
	likesCount,
}: {
	byline: ListShelfCardByline;
	metaLine: string;
	likesCount: number;
}) {
	return (
		<div className="flex min-w-0 items-center gap-3 px-0.5">
			<span className="relative size-9 shrink-0 overflow-hidden rounded-full bg-background">
				<PatronPortraitAvatar
					handle={byline.handle}
					avatarUrl={byline.avatarUrl}
					name={byline.name}
					width={36}
					height={36}
					className="size-full"
				/>
			</span>
			<div className="min-w-0 flex-1">
				<p className="truncate font-medium text-foreground text-sm leading-snug">
					{byline.name}
				</p>
				<p className="truncate text-muted-foreground text-sm leading-snug">
					@{byline.handle}
				</p>
			</div>
			{/* The card's own hidden text already says both of these. */}
			<div
				aria-hidden
				className="flex shrink-0 items-center gap-3 text-muted-foreground text-sm tabular-nums"
			>
				<span>{metaLine}</span>
				{likesCount > 0 ? (
					<span className="inline-flex items-center gap-1">
						<HeartGlyph18 className="size-3.5" />
						{likesCount}
					</span>
				) : null}
			</div>
		</div>
	);
}
