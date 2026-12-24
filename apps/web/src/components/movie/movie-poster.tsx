import IconHeartFilled from "@still/ui/icons/heart-filled";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import type { ReactNode } from "react";
import { DevelopingImage } from "@/components/media/developing-image";
import { MissingArtworkPlaceholder } from "@/components/media/missing-artwork-placeholder";
import {
	POSTER_FOIL_FRAME_CLASSNAME,
	PosterFoil,
} from "@/components/media/poster-foil";
import { PosterSampledScrim } from "@/components/movie/poster-sampled-scrim";
import { WatchlistNowOnLabel } from "@/components/watchlist/watchlist-now-on-label";
import { cataloguePosterHoverShellClassName } from "@/lib/catalogue-poster-hover";
import { igdbPosterDisplayUrl, isIgdbCdnUrl } from "@/lib/igdb-image-url";
import {
	isTmdbCdnUrl,
	tmdbCorsSrc,
	tmdbCrossOrigin,
} from "@/lib/tmdb-poster-url";

/** `lift` = slight Y translate (default). `elevation` = transitions.dev group lift + stack above neighbors. */
export type MoviePosterHoverEffect = "lift" | "elevation";

/**
 * Poster card — 2∶3 aspect with TMDb `sizes` hints.
 * `size="md"` (default) fills grid tracks so ultra-wide layouts grow artwork instead of thin 128 px strips.
 * Wraps in `<Link>` for accessibility / right-click open unless `linkable={false}` (detail hero).
 */
export function MoviePoster({
	movieId,
	title,
	posterUrl,
	size = "md",
	showTitle = false,
	/** Caption under the frame — `1` keeps dense grids on one line. */
	titleLines = 2,
	/** Extra classes on the under-frame title (e.g. `text-center` in filmography). */
	titleClassName,
	/** Adds a subtle inner bezel so the poster reads like a framed print. */
	filmFrame = false,
	/** Merges onto the poster frame (e.g. `rounded-2xl` for lobby grids). */
	frameClassName,
	/** Extra classes on the missing-art placeholder (e.g. onboarding `bg-background`). */
	emptyArtworkClassName,
	className,
	priority = false,
	/** Lobby catalogue: group lift + z-index instead of translate so the card reads over neighbors. */
	hoverEffect = "lift",
	/**
	 * When `hoverEffect` is `elevation`, mark this node as the `.t-avatar` group item.
	 * Parent tiles (`CataloguePosterTile`) own the class instead — pass `false` to avoid nesting.
	 */
	avatarGroupItem,
	/** `sheet` keeps hover lift under drawer scroll scrims (`z-30`). */
	hoverStacking = "catalogue",
	/** Catalogue tiles for TV use `/tv/[id]`; games use `/games/[id]`. */
	listingKind = "movie",
	/** When false, renders a static frame (no self-link) for in-page hero art. */
	linkable = true,
	/** Optional chip over the poster (e.g. TV diary scope on `/diary` grid). */
	posterCaption,
	/** Filled heart on the caption row when this log is a favorite. */
	posterCaptionFavorite = false,
	/** Provider mark beside a “Now on …” caption. */
	posterCaptionLogoUrl,
	/** Sample the poster for the bottom fade instead of a black gradient; `none` = clean artwork. */
	posterScrim = "black",
	/** Second line on the bottom scrim (e.g. diary entry count). */
	posterCaptionSubline,
	/** Left-align scrim lines for compact rails (e.g. season + episode). */
	posterCaptionAlign = "center",
	/**
	 * Sampled scrim fades on hover in dense grids; rails can keep episode copy visible.
	 * Ignored when `posterScrim` is not `sampled`.
	 */
	posterCaptionScrimHideOnHover = true,
	/** Decorative corner mark (top-right); convey its meaning via `accessibleLabelSuffix`. */
	posterBadge,
	/** Appended to the link's accessible name (e.g. `, streaming alert on`). */
	accessibleLabelSuffix,
	/** Link opens a `RadialToolkit` via `Shift+F10` / ContextMenu — advertise the keys. */
	radialMenuTrigger = false,
	/** React transition types for the link's navigation (e.g. the poster → hero morph). */
	linkTransitionTypes,
	/** Metallic sheen for a title rated 10. Say the score in the caption or label. */
	foil = false,
}: {
	linkTransitionTypes?: string[];
	movieId: number;
	title: string;
	posterUrl: string | null;
	/** `hero` = full width of parent on small screens (detail page), larger fixed widths from `md` up. */
	size?: "xs" | "sm" | "md" | "lg" | "hero";
	showTitle?: boolean;
	titleLines?: 1 | 2;
	titleClassName?: string;
	filmFrame?: boolean;
	frameClassName?: string;
	emptyArtworkClassName?: string;
	className?: string;
	priority?: boolean;
	hoverEffect?: MoviePosterHoverEffect;
	avatarGroupItem?: boolean;
	hoverStacking?: "catalogue" | "sheet";
	listingKind?: "movie" | "tv" | "game";
	linkable?: boolean;
	posterCaption?: string | null;
	posterCaptionFavorite?: boolean;
	posterCaptionLogoUrl?: string | null;
	posterScrim?: "black" | "sampled" | "none";
	posterCaptionSubline?: string | null;
	posterCaptionAlign?: "center" | "start";
	posterCaptionScrimHideOnHover?: boolean;
	posterBadge?: ReactNode;
	accessibleLabelSuffix?: string;
	radialMenuTrigger?: boolean;
	foil?: boolean;
}) {
	/** Default `md` stretches with grid tracks so ultra-wide shells don’t strand tiny thumbnails. */
	const dim =
		size === "hero"
			? "w-full shrink-0 md:w-72 lg:w-80 xl:w-[22rem] 2xl:w-[24rem]"
			: {
					xs: "w-14",
					sm: "w-24 shrink-0 sm:w-[6.875rem]",
					md: "w-full",
					lg: "w-full max-w-[16rem]",
				}[size];

	/** Detail hero: linked tiles keep flush edges on phones; static hero art stays rounded at every breakpoint. */
	const heroFrame =
		size === "hero"
			? linkable
				? "rounded-none md:rounded-md max-md:border-x-0 max-md:rounded-none"
				: "rounded-[1.25rem] border-border/70 sm:rounded-[1.5rem]"
			: "";

	const imageSizes =
		size === "hero"
			? "(max-width: 768px) 100vw, (max-width: 1536px) 360px, 420px"
			: "(max-width: 640px) 38vw, (max-width: 1024px) 28vw, (max-width: 1536px) 220px, 260px";

	const showFoil = foil && Boolean(posterUrl);
	const isElevation = hoverEffect === "elevation";
	const isAvatarGroupItem = avatarGroupItem ?? isElevation;
	const detailHref =
		listingKind === "tv"
			? `/tv/${movieId}`
			: listingKind === "game"
				? `/games/${movieId}`
				: `/movies/${movieId}`;

	const shellClassName = cn(
		"group block w-full min-w-0",
		// Lift + z-index live on the link (not clipped by `overflow-hidden` on the frame).
		isElevation &&
			cataloguePosterHoverShellClassName(hoverStacking, {
				avatarGroupItem: isAvatarGroupItem,
			}),
		className,
	);

	const frameShellClassName = cn(
		"poster-art relative aspect-[2/3] overflow-hidden border border-border bg-card",
		// Lobby passes `poster-ios-corners` — do not fight it with default `rounded-md`.
		frameClassName ? null : "rounded-md",
		!isElevation &&
			linkable &&
			"transition-transform duration-[var(--aker-duration)] ease-[var(--aker-ease)] group-hover:-translate-y-1 group-hover:border-desert-orange/40",
		isElevation && "border-0 transition-colors duration-200 ease-out",
		filmFrame &&
			"shadow-[inset_0_0_0_1px_rgba(0,0,0,0.5)] ring-1 ring-pure-white/12 ring-inset",
		heroFrame,
		dim,
		showFoil && POSTER_FOIL_FRAME_CLASSNAME,
		frameClassName,
	);

	const posterInner = (
		<>
			{/* `poster-art` lets elevation lobby grids target this frame for `:has()`-driven sibling grayscale. */}
			<div className={frameShellClassName}>
				{posterUrl ? (
					<DevelopingImage
						src={
							isIgdbCdnUrl(posterUrl)
								? igdbPosterDisplayUrl(posterUrl)
								: tmdbCorsSrc(posterUrl)
						}
						alt={title}
						sizes={imageSizes}
						className="object-cover"
						priority={priority}
						// TMDb already ships sized assets — skip Vercel Image Optimization.
						// IGDB covers are pre-sized the same way.
						unoptimized={isTmdbCdnUrl(posterUrl) || isIgdbCdnUrl(posterUrl)}
						crossOrigin={tmdbCrossOrigin(posterUrl)}
						// Block native image ghost-drag so lobby rails / reorder can grab-scroll.
						draggable={false}
					/>
				) : (
					// Missing TMDb art — morphing dots + “No poster available”.
					// When `showTitle` is on, the name sits under the frame (search parity);
					// otherwise print it on the empty cover so lobby tiles stay identifiable.
					<MissingArtworkPlaceholder
						label="No poster available"
						title={showTitle ? undefined : title}
						aria-label={`${title} (no poster)`}
						className={emptyArtworkClassName}
					/>
				)}
				{showFoil ? <PosterFoil /> : null}
				{posterBadge ? (
					<div className="pointer-events-none absolute top-2 right-2 z-10">
						{posterBadge}
					</div>
				) : null}
				{posterScrim !== "none" && (posterCaption || posterCaptionFavorite) ? (
					<PosterCaptionScrim
						posterUrl={posterUrl}
						scrim={posterScrim === "sampled" ? "sampled" : "black"}
						caption={posterCaption}
						favorite={posterCaptionFavorite}
						logoUrl={posterCaptionLogoUrl}
						subline={posterCaptionSubline}
						captionAlign={posterCaptionAlign}
						sampledScrimHideOnHover={posterCaptionScrimHideOnHover}
					/>
				) : null}
			</div>
			{/* Keep the under-frame title even when art is missing (search, dense grids). */}
			{showTitle ? (
				<p
					className={cn(
						"mt-2 min-w-0 text-[0.8rem] text-muted-foreground leading-snug sm:text-sm",
						titleLines === 1 ? "truncate" : "line-clamp-2 text-pretty",
						linkable && "group-hover:text-foreground",
						titleClassName,
					)}
				>
					{title}
				</p>
			) : null}
		</>
	);

	const linkAriaLabel = `${posterUrl ? title : `${title} (no poster)`}${accessibleLabelSuffix ?? ""}`;

	if (linkable) {
		return (
			<Link
				href={detailHref}
				transitionTypes={linkTransitionTypes}
				className={shellClassName}
				aria-label={linkAriaLabel}
				// No `aria-haspopup`: Enter navigates; the menu is a secondary shortcut.
				aria-keyshortcuts={
					radialMenuTrigger ? "Shift+F10 ContextMenu" : undefined
				}
			>
				{posterInner}
			</Link>
		);
	}

	return <div className={shellClassName}>{posterInner}</div>;
}

function PosterCaptionCopy({
	caption,
	favorite = false,
	logoUrl,
	subline,
	align = "center",
}: {
	caption?: string | null;
	favorite?: boolean;
	logoUrl?: string | null;
	subline?: string | null;
	align?: "center" | "start";
}) {
	const rowAlign =
		align === "start"
			? "justify-start text-left"
			: "justify-center text-center";
	return (
		<>
			<p
				className={cn(
					"pointer-events-auto flex w-full min-w-0 gap-1.5 text-white leading-snug tracking-wide drop-shadow-sm",
					align === "start"
						? "font-medium text-sm"
						: "font-semibold text-sm tracking-wide",
					rowAlign,
				)}
				title={caption ?? undefined}
			>
				{favorite ? (
					<IconHeartFilled
						aria-hidden
						className="size-3.5 shrink-0 text-desert-orange"
						size="14px"
					/>
				) : null}
				{caption ? (
					<WatchlistNowOnLabel label={caption} logoUrl={logoUrl} />
				) : null}
			</p>
			{subline ? (
				<p
					className={cn(
						"pointer-events-auto mt-0.5 w-full leading-snug",
						align === "start"
							? "text-left font-semibold text-base text-white"
							: "truncate text-white/75 text-xs",
					)}
					title={subline}
				>
					{subline}
				</p>
			) : null}
		</>
	);
}

function PosterCaptionScrim({
	posterUrl,
	scrim,
	caption,
	favorite = false,
	logoUrl,
	subline,
	captionAlign = "center",
	sampledScrimHideOnHover = true,
}: {
	posterUrl: string | null;
	scrim: "black" | "sampled";
	caption?: string | null;
	favorite?: boolean;
	logoUrl?: string | null;
	subline?: string | null;
	captionAlign?: "center" | "start";
	sampledScrimHideOnHover?: boolean;
}) {
	if (scrim === "sampled") {
		return (
			<PosterSampledScrim
				posterUrl={posterUrl}
				contentAlign={captionAlign === "start" ? "start" : "center"}
				hideOnHover={sampledScrimHideOnHover}
				isTwoLine={Boolean(subline)}
			>
				<PosterCaptionCopy
					caption={caption}
					favorite={favorite}
					logoUrl={logoUrl}
					subline={subline}
					align={captionAlign}
				/>
			</PosterSampledScrim>
		);
	}
	return (
		<div
			className={cn(
				"pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end bg-linear-to-t from-black/90 via-black/50 to-transparent pt-14 sm:pt-16",
				captionAlign === "start"
					? "items-start px-4 pb-3.5 text-left sm:px-5 sm:pb-4"
					: "items-center px-3 pb-3.5 text-center sm:pb-4",
			)}
		>
			<PosterCaptionCopy
				caption={caption}
				favorite={favorite}
				logoUrl={logoUrl}
				subline={subline}
				align={captionAlign}
			/>
		</div>
	);
}
