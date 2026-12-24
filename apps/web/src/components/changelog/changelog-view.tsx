"use client";

import { cn } from "@still/ui/lib/utils";
import {
	animate,
	motion,
	useMotionValue,
	useReducedMotion,
	useTransform,
} from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
	formatChangelogReleaseKicker,
	type ProductChangelogItem,
	type ProductChangelogMedia,
	type ProductChangelogRelease,
} from "@/lib/product-changelog";
import { profilePatronAvatarImageUrl } from "@/lib/profile-avatar";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/** Viewport fraction where a section counts as "being read" (from the top). */
const READING_ANCHOR = 0.3;
/** The active pill never looks empty — it starts a little filled. */
const MIN_PILL_FILL = 0.18;

type ChangelogSection = {
	id: string;
	release: ProductChangelogRelease;
	item: ProductChangelogItem;
	isFirstOfRelease: boolean;
};

function sectionId(releaseId: string, index: number): string {
	return `${releaseId}-${index + 1}`;
}

function flattenSections(
	releases: readonly ProductChangelogRelease[],
): ChangelogSection[] {
	return releases.flatMap((release) =>
		release.items.map((item, index) => ({
			id: sectionId(release.id, index),
			release,
			item,
			isFirstOfRelease: index === 0,
		})),
	);
}

/**
 * Scroll-spy — which item is being read and how far through it (0–1).
 * Drives the table of contents' active pill.
 */
function useReadingPosition(sectionIds: readonly string[]) {
	const [position, setPosition] = useState({
		activeId: sectionIds[0] ?? null,
		progress: 0,
	});

	useEffect(() => {
		let frame = 0;
		const measure = () => {
			frame = 0;
			const anchor = window.innerHeight * READING_ANCHOR;
			let activeId = sectionIds[0] ?? null;
			let progress = 0;
			for (const id of sectionIds) {
				const el = document.getElementById(id);
				if (!el) continue;
				const rect = el.getBoundingClientRect();
				if (rect.top > anchor) break;
				activeId = id;
				progress = Math.min(
					1,
					Math.max(0, (anchor - rect.top) / Math.max(rect.height, 1)),
				);
			}
			const rounded = Math.round(progress * 100) / 100;
			setPosition((prev) =>
				prev.activeId === activeId && prev.progress === rounded
					? prev
					: { activeId, progress: rounded },
			);
		};
		const schedule = () => {
			if (frame === 0) frame = window.requestAnimationFrame(measure);
		};
		measure();
		window.addEventListener("scroll", schedule, { passive: true });
		window.addEventListener("resize", schedule);
		return () => {
			if (frame !== 0) window.cancelAnimationFrame(frame);
			window.removeEventListener("scroll", schedule);
			window.removeEventListener("resize", schedule);
		};
	}, [sectionIds]);

	return position;
}

function scrollToSection(id: string) {
	const el = document.getElementById(id);
	if (!el) return;
	const reduceMotion = window.matchMedia(
		"(prefers-reduced-motion: reduce)",
	).matches;
	el.scrollIntoView({
		behavior: reduceMotion ? "auto" : "smooth",
		block: "start",
	});
	window.history.replaceState(null, "", `#${id}`);
}

function ThanksChip({ handle, name }: { handle: string; name: string }) {
	const [portraitFailed, setPortraitFailed] = useState(false);
	return (
		<Link
			href={`/profile/${encodeURIComponent(handle)}`}
			className="inline-flex h-8 items-center gap-2 rounded-full bg-background py-1 pr-3 pl-1 font-medium text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground/60 [@media(hover:hover)]:hover:bg-background/70"
		>
			<span className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-muted font-semibold text-[10px] uppercase">
				{portraitFailed ? (
					name.slice(0, 1)
				) : (
					// biome-ignore lint/performance/noImgElement: proxied avatar, 24px chip
					<img
						src={tmdbCorsSrc(profilePatronAvatarImageUrl(handle))}
						crossOrigin={tmdbCrossOrigin(profilePatronAvatarImageUrl(handle))}
						alt=""
						className="size-full object-cover"
						onError={() => setPortraitFailed(true)}
						// The error can fire before hydration attaches onError — catch it on mount.
						ref={(img) => {
							if (img?.complete && img.naturalWidth === 0)
								setPortraitFailed(true);
						}}
					/>
				)}
			</span>
			{name}
			<span className="font-normal text-foreground/45">@{handle}</span>
		</Link>
	);
}

function ChangelogMedia({ media }: { media: ProductChangelogMedia }) {
	return (
		// clip-path keeps the rounded corners on composited video layers.
		<div className="relative mt-8 aspect-16/9 overflow-hidden rounded-[2rem] bg-background [clip-path:inset(0_round_2rem)]">
			{media.kind === "video" ? (
				<video
					className="absolute inset-0 size-full object-cover"
					src={media.src}
					autoPlay
					muted
					loop
					playsInline
					preload="metadata"
					aria-label={media.ariaLabel}
				/>
			) : (
				<Image
					src={tmdbCorsSrc(media.src)}
					crossOrigin={tmdbCrossOrigin(media.src)}
					alt={media.alt}
					fill
					className="object-cover"
					sizes="(max-width: 1024px) 100vw, 860px"
					unoptimized
				/>
			)}
		</div>
	);
}

function ChangelogItemSection({
	section,
	thanksNames,
}: {
	section: ChangelogSection;
	thanksNames: Readonly<Record<string, string>>;
}) {
	const { item, release } = section;
	const [leadParagraph, ...restParagraphs] = item.paragraphs ?? [];
	return (
		<section
			id={section.id}
			aria-labelledby={`${section.id}-title`}
			className="scroll-mt-76"
		>
			<h3
				id={`${section.id}-title`}
				className="text-balance font-medium text-3xl text-foreground tracking-tight sm:text-4xl"
			>
				{item.title ?? release.headline}
			</h3>
			<p className="mt-3 max-w-3xl text-pretty text-foreground text-lg leading-snug sm:text-xl">
				{item.body}
			</p>
			{item.thanks ? (
				<p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-foreground text-lg sm:text-xl">
					Thanks to{" "}
					<ThanksChip
						handle={item.thanks.handle}
						name={thanksNames[item.thanks.handle] ?? item.thanks.handle}
					/>{" "}
					{item.thanks.for}
				</p>
			) : null}
			{item.media ? <ChangelogMedia media={item.media} /> : null}
			{leadParagraph ? (
				<div className="mt-8 max-w-3xl space-y-6 text-pretty text-lg leading-snug sm:text-xl">
					<p className="text-foreground">{leadParagraph}</p>
					{restParagraphs.map((paragraph) => (
						<p key={paragraph.slice(0, 48)} className="text-foreground/50">
							{paragraph}
						</p>
					))}
				</div>
			) : null}
		</section>
	);
}

/** Row height + gap of a table-of-contents item — the pill moves by this pitch. */
const TOC_ROW_PX = 48;
const TOC_ROW_GAP_PX = 4;
/** Leading edge of the pill moves fast, trailing edge lags — an elastic stretch. */
const PILL_LEAD_SPRING = {
	type: "spring",
	stiffness: 520,
	damping: 40,
} as const;
const PILL_TRAIL_SPRING = {
	type: "spring",
	stiffness: 190,
	damping: 26,
} as const;

/**
 * Active-item pill: an opaque track whose top and bottom edges spring
 * separately, so moving to the next item stretches it and then settles.
 * The white fill shows how far through the item you've read.
 */
function TocPill({
	activeIndex,
	progress,
	isClosed,
}: {
	activeIndex: number;
	progress: number;
	/** Patch note finished — the pill closes up into its last item. */
	isClosed: boolean;
}) {
	const reduceMotion = useReducedMotion();
	const targetTop = activeIndex * (TOC_ROW_PX + TOC_ROW_GAP_PX);
	const top = useMotionValue(targetTop);
	// Starts collapsed at the top edge — on mount (a new patch note becomes active)
	// the pill grows down into its item instead of just appearing.
	const bottom = useMotionValue(
		reduceMotion ? targetTop + TOC_ROW_PX : targetTop,
	);
	const height = useTransform(() => bottom.get() - top.get());
	const fill = useMotionValue(Math.max(progress, MIN_PILL_FILL));
	// Grow the fill by height (not scaleY) so its rounded ends keep their shape.
	const fillHeight = useTransform(() => `${fill.get() * 100}%`);

	useEffect(() => {
		const nextBottom = isClosed ? targetTop : targetTop + TOC_ROW_PX;
		if (reduceMotion) {
			top.set(targetTop);
			bottom.set(nextBottom);
			return;
		}
		const movingDown = targetTop > top.get();
		const topAnim = animate(
			top,
			targetTop,
			movingDown ? PILL_TRAIL_SPRING : PILL_LEAD_SPRING,
		);
		const bottomAnim = animate(
			bottom,
			nextBottom,
			movingDown ? PILL_LEAD_SPRING : PILL_TRAIL_SPRING,
		);
		return () => {
			topAnim.stop();
			bottomAnim.stop();
		};
	}, [targetTop, isClosed, reduceMotion, top, bottom]);

	useEffect(() => {
		const next = Math.max(progress, MIN_PILL_FILL);
		if (reduceMotion) {
			fill.set(next);
			return;
		}
		const anim = animate(fill, next, {
			type: "spring",
			visualDuration: 0.2,
			bounce: 0,
		});
		return () => anim.stop();
	}, [progress, reduceMotion, fill]);

	return (
		<motion.span
			aria-hidden
			className="pointer-events-none absolute left-0 w-3 overflow-hidden rounded-full bg-foreground/25"
			style={{ top, height }}
		>
			<motion.span
				className="absolute inset-x-0 top-0 rounded-full bg-foreground"
				style={{ height: fillHeight }}
			/>
		</motion.span>
	);
}

/** This release's items — pinned beside it while you read it. */
function ReleaseToc({
	release,
	activeIndex,
	progress,
	isClosed,
}: {
	release: ProductChangelogRelease;
	activeIndex: number | null;
	progress: number;
	isClosed: boolean;
}) {
	return (
		<nav aria-label={`${release.headline} — contents`}>
			<p className="font-medium text-muted-foreground text-sm tabular-nums">
				{formatChangelogReleaseKicker(release)}
			</p>
			<p className="mt-2 max-w-[18rem] text-balance font-medium text-2xl text-foreground leading-tight tracking-tight">
				{release.headline}
			</p>
			<ol
				className="relative mt-8 flex flex-col"
				style={{ gap: TOC_ROW_GAP_PX }}
			>
				{activeIndex !== null ? (
					<TocPill
						activeIndex={activeIndex}
						progress={progress}
						isClosed={isClosed}
					/>
				) : null}
				{release.items.map((item, index) => {
					const id = sectionId(release.id, index);
					const isActive = index === activeIndex;
					return (
						<li key={id}>
							<a
								href={`#${id}`}
								aria-current={isActive ? "location" : undefined}
								onClick={(e) => {
									e.preventDefault();
									scrollToSection(id);
								}}
								className={cn(
									"flex items-center gap-4 text-xl leading-tight transition-colors duration-200",
									isActive
										? "text-foreground"
										: "text-foreground/70 [@media(hover:hover)]:hover:text-foreground",
								)}
								style={{ height: TOC_ROW_PX }}
							>
								<span
									aria-hidden
									className="grid w-3 shrink-0 place-items-center"
								>
									{/* Hidden under the active pill so it never shows through. */}
									<span
										className={cn(
											"size-2.5 rounded-full bg-foreground/45 transition-opacity duration-200",
											isActive && "opacity-0",
										)}
									/>
								</span>
								{item.title ?? release.headline}
							</a>
						</li>
					);
				})}
			</ol>
		</nav>
	);
}

/**
 * One patch note — its own row: the contents column on the left stays pinned
 * while you read this release and scrolls away with it, so the next release's
 * contents start level with its content (like Mobbin's changelog).
 */
function ChangelogReleaseBlock({
	release,
	sections,
	activeId,
	progress,
	isPassed,
	thanksNames,
}: {
	release: ProductChangelogRelease;
	sections: readonly ChangelogSection[];
	activeId: string | null;
	progress: number;
	/** Already read past — the pill closes up on the last item while it scrolls away. */
	isPassed: boolean;
	thanksNames: Readonly<Record<string, string>>;
}) {
	const readingIndex = sections.findIndex((s) => s.id === activeId);
	const activeIndex = isPassed
		? sections.length - 1
		: readingIndex === -1
			? null
			: readingIndex;
	const pillProgress = isPassed ? 1 : progress;
	return (
		<article
			aria-labelledby={`${release.id}-headline`}
			className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)]"
		>
			<div className="hidden lg:block">
				<div className="sticky top-76">
					<ReleaseToc
						release={release}
						activeIndex={activeIndex}
						progress={pillProgress}
						isClosed={isPassed}
					/>
				</div>
			</div>
			<div className="min-w-0">
				{/* On desktop the release header lives in the pinned column. */}
				<header className="mb-10 lg:sr-only">
					<p className="font-medium text-muted-foreground text-sm tabular-nums">
						{formatChangelogReleaseKicker(release)}
					</p>
					<h2
						id={`${release.id}-headline`}
						className="mt-2 text-balance font-semibold text-4xl text-foreground tracking-tight"
					>
						{release.headline}
					</h2>
				</header>
				<div className="space-y-20 sm:space-y-24">
					{sections.map((section) => (
						<ChangelogItemSection
							key={section.id}
							section={section}
							thanksNames={thanksNames}
						/>
					))}
				</div>
			</div>
		</article>
	);
}

/**
 * `/changelog` — centered header, then one row per patch note: its contents
 * pinned on the left (the active item's pill fills as you read), items on the right.
 */
export function ChangelogView({
	releases,
	thanksNames = {},
}: {
	releases: readonly ProductChangelogRelease[];
	/** handle → display name for credit chips (falls back to the handle). */
	thanksNames?: Readonly<Record<string, string>>;
}) {
	const sections = useMemo(() => flattenSections(releases), [releases]);
	const sectionIds = useMemo(() => sections.map((s) => s.id), [sections]);
	const { activeId, progress } = useReadingPosition(sectionIds);
	const activeReleaseIndex = releases.findIndex((release) =>
		sections.some((s) => s.id === activeId && s.release.id === release.id),
	);

	return (
		<div className="px-2 py-12 text-foreground sm:px-6 lg:px-12 lg:py-16 xl:px-20">
			<header className="text-center">
				<h1 className="font-semibold text-5xl tracking-tight sm:text-6xl">
					Changelogs
				</h1>
				<p className="mt-2 text-muted-foreground text-sm sm:text-base">
					History of updates and features added till now
				</p>
			</header>
			<div className="mt-14 space-y-40 pb-16 sm:space-y-64 lg:mt-24">
				{releases.map((release, index) => (
					<ChangelogReleaseBlock
						key={release.id}
						release={release}
						sections={sections.filter((s) => s.release.id === release.id)}
						activeId={activeId}
						progress={progress}
						isPassed={index < activeReleaseIndex}
						thanksNames={thanksNames}
					/>
				))}
			</div>
			<BottomFade />
		</div>
	);
}

/** Distance (px) from the end of the page where the bottom fade switches off. */
const BOTTOM_FADE_END_PX = 24;

/**
 * Text dissolves into the page at the bottom of the screen while you scroll;
 * hidden at the very end so the last lines are never covered.
 */
function BottomFade() {
	const [isAtEnd, setIsAtEnd] = useState(false);

	useEffect(() => {
		let frame = 0;
		const measure = () => {
			frame = 0;
			const remaining =
				document.documentElement.scrollHeight -
				(window.scrollY + window.innerHeight);
			setIsAtEnd(remaining <= BOTTOM_FADE_END_PX);
		};
		const schedule = () => {
			if (frame === 0) frame = window.requestAnimationFrame(measure);
		};
		measure();
		window.addEventListener("scroll", schedule, { passive: true });
		window.addEventListener("resize", schedule);
		return () => {
			if (frame !== 0) window.cancelAnimationFrame(frame);
			window.removeEventListener("scroll", schedule);
			window.removeEventListener("resize", schedule);
		};
	}, []);

	return (
		<div
			aria-hidden
			className={cn(
				"pointer-events-none fixed inset-x-0 bottom-0 z-10 h-40 bg-linear-to-t from-card via-card/70 to-card/0 transition-opacity duration-300 ease-out motion-reduce:transition-none",
				isAtEnd ? "opacity-0" : "opacity-100",
			)}
		/>
	);
}
