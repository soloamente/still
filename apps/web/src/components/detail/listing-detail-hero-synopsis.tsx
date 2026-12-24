"use client";

import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { DetailDrawerScrollBody } from "@/components/movie/detail-drawer-scroll-body";
import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import { SheetScrollScrims } from "@/components/movie/sheet-scroll-scrims";
import { ReviewSlideCursorCtaButton } from "@/components/review/review-slide-cursor-cta-button";
import { isIgdbCdnUrl, isSteamCdnUrl } from "@/lib/igdb-image-url";
import { resolveListingDetailHeroSynopsis } from "@/lib/listing-detail-hero-synopsis";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";

const SYNOPSIS_MAX_WIDTH_CLASS = "max-w-md";

const SYNOPSIS_TEXT_CLASS = `w-full ${SYNOPSIS_MAX_WIDTH_CLASS} text-pretty text-foreground/85 text-sm sm:text-base leading-relaxed`;

/** Hero overview clamp — long TMDb overviews use the review-slide blur + CTA. */
const SYNOPSIS_LINE_CLAMP_CLASS = "line-clamp-5";

/** Press feedback — same modal scale token as review carousel slides. */
const SYNOPSIS_PRESS_CLASS =
	"transition-transform duration-[var(--page-slide-dur)] ease-[var(--page-slide-ease)] motion-reduce:transition-none active:scale-[var(--modal-scale)] motion-reduce:active:scale-100";

/**
 * Hero synopsis under film/TV title. Long overviews truncate; hover blurs and
 * invites a tap to read the full description (review-carousel pattern).
 */
export function ListingDetailHeroSynopsis({
	title,
	overview,
	posterUrl = null,
	kindLabel = "Description",
	className,
}: {
	title: string;
	overview: string | null | undefined;
	/** Poster / cover / portrait shown as the drawer centrepiece (actor-drawer style). */
	posterUrl?: string | null;
	/** Small uppercase label above the title in the drawer. */
	kindLabel?: string;
	className?: string;
}) {
	const synopsis = resolveListingDetailHeroSynopsis(overview);
	const [sheetOpen, setSheetOpen] = useState(false);
	const scrollRef = useRef<HTMLDivElement>(null);
	const titleRef = useRef<HTMLHeadingElement>(null);
	// Title chip in the handle row steps in once the drawer's own title scrolls away.
	const [titleVisible, setTitleVisible] = useState(true);
	useEffect(() => {
		const root = scrollRef.current;
		const heading = titleRef.current;
		if (!sheetOpen || !root || !heading) return;
		const observer = new IntersectionObserver(
			([entry]) => setTitleVisible(entry?.isIntersecting ?? true),
			{ root, threshold: 0 },
		);
		observer.observe(heading);
		return () => {
			observer.disconnect();
			setTitleVisible(true);
		};
	}, [sheetOpen]);
	const scrollFadesKey = synopsis
		? `${title}:${synopsis.full.length}`
		: "closed";
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		scrollRef,
		sheetOpen,
		scrollFadesKey,
	);

	if (!synopsis) return null;

	if (!synopsis.isTruncated) {
		return (
			<p className={cn("mt-4", SYNOPSIS_TEXT_CLASS, className)}>
				{synopsis.full}
			</p>
		);
	}

	const handleOpen = () => {
		setSheetOpen(true);
	};

	return (
		<>
			{/* zone-hover: blur + CTA on any hover inside the hero synopsis block. */}
			<div
				className={cn(
					"relative mt-4 w-full",
					SYNOPSIS_MAX_WIDTH_CLASS,
					className,
				)}
			>
				<ReviewSlideCursorCtaButton
					label="View more"
					className={cn(
						"t-review-slide t-review-slide--truncated t-review-slide--zone-hover group/synopsis w-full select-none border-none bg-transparent p-0 text-center",
						SYNOPSIS_PRESS_CLASS,
						"[-webkit-tap-highlight-color:transparent]",
					)}
					aria-haspopup="dialog"
					aria-label={`Read full description for ${title}`}
					onClick={handleOpen}
				>
					<div className="t-review-slide__post w-full">
						<p
							data-review-body=""
							className={cn(
								SYNOPSIS_TEXT_CLASS,
								SYNOPSIS_LINE_CLAMP_CLASS,
								"outline-none",
							)}
						>
							{synopsis.full}
						</p>
					</div>
				</ReviewSlideCursorCtaButton>
			</div>

			<DetailVaulSheet
				open={sheetOpen}
				onOpenChange={setSheetOpen}
				title={`${title} — description`}
				description={`Full plot summary for ${title}.`}
				handleLeading={
					<SynopsisDrawerLeading
						title={title}
						posterUrl={posterUrl}
						visible={!titleVisible}
					/>
				}
			>
				{/* Same layout as the cast & crew drawer: art as the centrepiece, label, big title, lead copy. */}
				<div className="relative isolate flex min-h-0 w-full flex-1 flex-col">
					<DetailDrawerScrollBody scrollRef={scrollRef}>
						<div className="mx-auto w-full max-w-4xl pb-10">
							<header className="mx-auto flex max-w-2xl flex-col items-center pt-2 text-center">
								{posterUrl ? (
									<div className="relative aspect-[2/3] w-40 overflow-hidden rounded-[1.75rem] bg-background shadow-mobbin-xl sm:w-48">
										<Image
											src={posterUrl}
											alt=""
											fill
											sizes="192px"
											unoptimized={isRemoteCdnArt(posterUrl)}
											className="object-cover"
										/>
									</div>
								) : null}
								<p
									className={cn(
										"font-medium text-muted-foreground text-xs uppercase tracking-[0.14em]",
										posterUrl ? "mt-6" : null,
									)}
								>
									{kindLabel}
								</p>
								<h2
									ref={titleRef}
									className="mt-2 text-balance font-semibold text-3xl text-foreground tracking-tight sm:text-4xl"
								>
									{title}
								</h2>
							</header>

							<section className="mx-auto mt-10 flex max-w-2xl flex-col items-center px-1 text-center">
								<p className="text-pretty font-semibold text-foreground text-xl leading-snug tracking-tight sm:text-2xl">
									{synopsis.full}
								</p>
							</section>
						</div>
					</DetailDrawerScrollBody>
					<SheetScrollScrims
						showHeaderFade={showHeaderFade}
						showFooterFade={showFooterFade}
						footerTone="default"
					/>
				</div>
			</DetailVaulSheet>
		</>
	);
}

/** IGDB / Steam art is pre-sized (and Steam is not an optimizer host). */
function isRemoteCdnArt(src: string): boolean {
	return (
		isIgdbCdnUrl(src) ||
		isSteamCdnUrl(src) ||
		// Artist photos and Apple covers: already sized, and not hosts the optimizer may fetch.
		/^https:\/\/((thumb|upload)\.wikimedia\.org|[\w-]+\.mzstatic\.com)\//.test(
			src,
		)
	);
}

/** Handle-row chip (art + title), actor-drawer style — hidden while the big title is on screen. */
function SynopsisDrawerLeading({
	title,
	posterUrl,
	visible,
}: {
	title: string;
	posterUrl: string | null;
	visible: boolean;
}) {
	return (
		<div
			aria-hidden={visible ? undefined : true}
			className={cn(
				"flex min-w-0 items-center gap-3 transition-[opacity,filter,translate] duration-300 ease-out motion-reduce:transition-none",
				visible
					? "opacity-100 blur-0"
					: "pointer-events-none translate-y-1 opacity-0 blur-[2px]",
			)}
		>
			{posterUrl ? (
				<span className="relative h-12 w-8 shrink-0 overflow-hidden rounded-lg bg-background max-sm:h-10 max-sm:w-[1.666rem]">
					<Image
						src={posterUrl}
						alt=""
						fill
						sizes="32px"
						unoptimized={isRemoteCdnArt(posterUrl)}
						className="object-cover"
					/>
				</span>
			) : null}
			<span className="truncate font-medium text-foreground text-sm sm:text-base">
				{title}
			</span>
		</div>
	);
}
