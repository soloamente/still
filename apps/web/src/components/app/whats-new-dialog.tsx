"use client";

import { cn } from "@still/ui/lib/utils";
import { ArrowUpRight, ChevronLeft } from "lucide-react";
import { MetalFx, resumeShared } from "metal-fx";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { APP_MODAL_OVERLAY_CLASS } from "@/lib/app-modal-layer";
import { DETAIL_MOTION_PRESSABLE_CLASS } from "@/lib/detail-action-motion";
import { getProductChangelogRelease } from "@/lib/product-changelog";
import { profilePatronAvatarImageUrl } from "@/lib/profile-avatar";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { useLockDrawerScroll } from "@/lib/use-lock-drawer-scroll";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { useWebGlEffectsAvailable } from "@/lib/use-web-gl-effects-available";
import type {
	WhatsNewContributor,
	WhatsNewOverview,
	WhatsNewRelease,
	WhatsNewSlide,
	WhatsNewSlideMedia,
} from "@/lib/whats-new-releases";
import {
	introSettleMs,
	isTypingTarget,
	StackCard,
	stackPeekPx,
} from "./card-stack";
import { WHATS_NEW_STACK_TUNING } from "./whats-new-stack-tuning";
import { WhatsNewVisual } from "./whats-new-visuals";

/**
 * Smooth black scrim — reuses the app modal layer (z-index, portal contract) but
 * drops its blur: this dialog wants a plain fade, not the sheet progressive blur.
 */
/**
 * Fixed card height on desktop so a release's copy length never resizes the
 * dialog: 405px content + the card's 8px padding = the 421px front card.
 */
const WHATS_NEW_CARD_CONTENT_CLASS =
	"flex min-h-0 flex-1 flex-col gap-2 md:min-h-[405px] md:flex-row";

const OVERLAY_CLASS = cn(
	APP_MODAL_OVERLAY_CLASS,
	"place-items-center px-3 py-6 backdrop-blur-none sm:px-6",
);

const pillButtonClass = cn(
	"inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 font-medium text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-foreground/60 sm:gap-2 sm:px-5",
	DETAIL_MOTION_PRESSABLE_CLASS,
);
const secondaryButtonClass = cn(
	pillButtonClass,
	"bg-background text-foreground [@media(hover:hover)]:hover:bg-background/70",
);
const primaryButtonClass = cn(
	pillButtonClass,
	"bg-foreground text-background [@media(hover:hover)]:hover:bg-foreground/90",
);

/** `Update v0.3.4` — falls back to the release date when the changelog has no version. */
function updatePillLabel(releaseId: string): string | null {
	const entry = getProductChangelogRelease(releaseId);
	const version = entry?.versionLabel?.trim();
	if (!version) return entry?.dateLabel ?? null;
	return `Update ${version.startsWith("v") ? version : `v${version}`}`;
}

function MutedPill({ children }: { children: ReactNode }) {
	return (
		<span className="inline-flex h-7 shrink-0 items-center rounded-full bg-background px-3 font-medium text-muted-foreground text-xs tabular-nums">
			{children}
		</span>
	);
}

const VERSION_PILL_CLASS =
	"inline-flex h-7 shrink-0 items-center rounded-full px-3 font-medium text-black text-xs tabular-nums";

/**
 * Release version pill — white plate with an animated silver metal-fx edge
 * when WebGL can run (needs the lost-context fix in `patches/metal-fx@1.0.4.patch`).
 */
function VersionPill({ children }: { children: ReactNode }) {
	const webGlAvailable = useWebGlEffectsAvailable();
	const reducedMotion = usePrefersReducedMotion();
	const animated = webGlAvailable && !reducedMotion;

	// Same as the account-menu Upgrade button: kick the shared RAF so the
	// shader keeps moving inside the portaled dialog instead of freezing.
	useEffect(() => {
		if (!animated) return;
		resumeShared();
		let frame2 = 0;
		const frame1 = window.requestAnimationFrame(() => {
			resumeShared();
			frame2 = window.requestAnimationFrame(() => resumeShared());
		});
		return () => {
			window.cancelAnimationFrame(frame1);
			window.cancelAnimationFrame(frame2);
		};
	}, [animated]);

	if (!animated) {
		return (
			<span className={cn(VERSION_PILL_CLASS, "bg-white")}>{children}</span>
		);
	}
	return (
		<MetalFx
			preset="silver"
			variant="button"
			theme="light"
			paused={false}
			// Paint the shader across the whole 28px pill (not a 1px ring) so the
			// light plate shows a soft moving chrome edge instead of a hard border.
			ringCssPx={14}
			className="account-menu-metal-fx visible! inline-flex shrink-0 rounded-full"
		>
			<span className={VERSION_PILL_CLASS}>{children}</span>
		</MetalFx>
	);
}

function ContributorChip({
	contributor,
	onNavigate,
}: {
	contributor: WhatsNewContributor;
	onNavigate: () => void;
}) {
	const [portraitFailed, setPortraitFailed] = useState(false);
	return (
		<Link
			href={`/profile/${encodeURIComponent(contributor.handle)}`}
			onClick={onNavigate}
			className="inline-flex h-7 items-center gap-1.5 rounded-full bg-background py-1 pr-2.5 pl-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-foreground/60 [@media(hover:hover)]:hover:bg-background/70"
		>
			<span className="relative grid size-5 shrink-0 place-items-center overflow-hidden rounded-full bg-muted font-semibold text-[9px] text-foreground uppercase">
				{portraitFailed ? (
					contributor.name.slice(0, 1)
				) : (
					// biome-ignore lint/performance/noImgElement: proxied avatar, 20px chip
					<img
						src={tmdbCorsSrc(profilePatronAvatarImageUrl(contributor.handle))}
						crossOrigin={tmdbCrossOrigin(
							profilePatronAvatarImageUrl(contributor.handle),
						)}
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
			<span className="font-medium text-foreground">{contributor.name}</span>
			<span className="text-muted-foreground">{contributor.role}</span>
		</Link>
	);
}

/** Front card — release summary, contributors, topic pills. */
function OverviewCardBody({
	overview,
	pillLabel,
	slideCount,
	titleId,
	descriptionId,
	onClose,
	onExplore,
}: {
	overview: WhatsNewOverview;
	pillLabel: string | null;
	slideCount: number;
	titleId: string;
	descriptionId: string;
	onClose: () => void;
	onExplore: () => void;
}) {
	const contributors = overview.contributors ?? [];
	return (
		<>
			<div className="flex min-w-0 flex-col p-4 sm:p-5 md:flex-1">
				<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
					{pillLabel ? <VersionPill>{pillLabel}</VersionPill> : null}
					<h2
						id={titleId}
						className="text-balance font-semibold text-foreground text-lg tracking-tight"
					>
						{overview.title}
					</h2>
				</div>
				<p
					id={descriptionId}
					className="mt-5 max-w-sm text-pretty text-foreground/90 text-sm leading-snug"
				>
					{overview.body}
				</p>
				{contributors.length > 0 ? (
					<div className="mt-8 md:mt-auto md:pt-10">
						<p className="text-foreground text-sm">Contributors</p>
						<div className="mt-3 flex flex-wrap gap-1.5">
							{contributors.map((contributor) => (
								<ContributorChip
									key={contributor.handle}
									contributor={contributor}
									onNavigate={onClose}
								/>
							))}
						</div>
					</div>
				) : null}
				<div
					className={cn(
						"mt-6 grid gap-2",
						slideCount > 0 ? "grid-cols-2" : "grid-cols-1",
						contributors.length === 0 && "md:mt-auto",
					)}
				>
					<button
						type="button"
						className={secondaryButtonClass}
						onClick={onClose}
					>
						Close
					</button>
					{slideCount > 0 ? (
						<button
							type="button"
							data-card-stack-primary
							className={primaryButtonClass}
							onClick={onExplore}
						>
							Explore
							<span className="text-background/50">
								{slideCount} {slideCount === 1 ? "slide" : "slides"}
							</span>
						</button>
					) : null}
				</div>
			</div>
			<ul className="flex min-h-24 flex-1 flex-wrap content-start gap-2 rounded-[1.5rem] bg-foreground/[0.04] p-3 sm:p-4 md:w-[48%] md:flex-none md:flex-col md:flex-nowrap md:items-end md:gap-2.5">
				{overview.topics.map((topic) => (
					<li
						key={topic}
						className="rounded-full bg-foreground/25 px-4 py-1.5 text-base text-foreground md:text-xl"
					>
						{topic}
					</li>
				))}
			</ul>
		</>
	);
}

function SlideMedia({
	media,
	playing,
}: {
	media: WhatsNewSlideMedia;
	playing: boolean;
}) {
	const videoRef = useRef<HTMLVideoElement>(null);

	useEffect(() => {
		const video = videoRef.current;
		if (!video) return;
		if (playing) {
			void video.play().catch(() => {
				// Autoplay blocked — the first frame stays.
			});
		} else {
			video.pause();
		}
	}, [playing]);

	if (media.kind === "visual") {
		return (
			<WhatsNewVisual
				visual={media.visual}
				ariaLabel={media.ariaLabel}
				playing={playing}
			/>
		);
	}
	if (media.kind === "video") {
		return (
			<video
				ref={videoRef}
				className="absolute inset-0 size-full object-cover"
				src={media.src}
				muted
				playsInline
				loop
				preload="metadata"
				aria-label={media.ariaLabel}
			/>
		);
	}
	return (
		<Image
			src={tmdbCorsSrc(media.src)}
			crossOrigin={tmdbCrossOrigin(media.src)}
			alt={media.alt}
			fill
			className="object-cover"
			sizes="(max-width: 768px) 100vw, 380px"
			unoptimized
		/>
	);
}

/** Feature card behind the overview — copy left, media right. */
function SlideCardBody({
	slide,
	index,
	count,
	isFront,
	fullReleaseHref,
	onBack,
	onNext,
	onClose,
}: {
	slide: WhatsNewSlide;
	index: number;
	count: number;
	isFront: boolean;
	fullReleaseHref: string;
	onBack: () => void;
	onNext: () => void;
	onClose: () => void;
}) {
	const isLast = index === count - 1;
	const paragraphs =
		slide.bodyParagraphs && slide.bodyParagraphs.length > 0
			? slide.bodyParagraphs
			: [slide.description];

	return (
		<>
			<div className="flex min-w-0 flex-col p-4 sm:p-5 md:flex-1">
				<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
					<MutedPill>
						{index + 1} of {count}
					</MutedPill>
					<h3 className="text-balance font-semibold text-foreground text-lg tracking-tight">
						{slide.title}
					</h3>
				</div>
				<div className="mt-5 max-w-sm space-y-3 text-pretty text-foreground/90 text-sm leading-snug">
					{paragraphs.map((paragraph) => (
						<p key={paragraph.slice(0, 48)}>{paragraph}</p>
					))}
					{slide.thanks ? (
						<p className="text-muted-foreground">
							Thanks to{" "}
							<Link
								href={`/profile/${encodeURIComponent(slide.thanks.handle)}`}
								className="font-medium text-foreground underline-offset-2 hover:underline"
								onClick={onClose}
							>
								@{slide.thanks.handle}
							</Link>{" "}
							{slide.thanks.for}
						</p>
					) : null}
				</div>
				{slide.detailCard ? (
					<div className="mt-4 max-w-sm rounded-2xl bg-background px-4 py-3 text-sm">
						<p className="font-medium text-foreground">
							{slide.detailCard.title}
						</p>
						<p className="mt-1 text-pretty text-muted-foreground leading-snug">
							{slide.detailCard.body}
						</p>
					</div>
				) : null}
				{isLast ? (
					// Last card: always offer the full release notes as the primary action.
					<div className="mt-6 grid grid-cols-[auto_1fr_1.4fr] gap-2 md:mt-auto md:pt-6">
						<button
							type="button"
							aria-label="Back"
							className={cn(secondaryButtonClass, "w-11 px-0 sm:px-0")}
							onClick={onBack}
						>
							<ChevronLeft className="size-4" aria-hidden />
						</button>
						<button
							type="button"
							className={secondaryButtonClass}
							onClick={onClose}
						>
							Done
						</button>
						<Link
							href={fullReleaseHref}
							data-card-stack-primary
							className={primaryButtonClass}
							onClick={onClose}
						>
							Full changelog
							<ArrowUpRight className="size-4 opacity-60" aria-hidden />
						</Link>
					</div>
				) : (
					<div className="mt-6 grid grid-cols-2 gap-2 md:mt-auto md:pt-6">
						<button
							type="button"
							className={secondaryButtonClass}
							onClick={onBack}
						>
							Back
						</button>
						<button
							type="button"
							data-card-stack-primary
							className={primaryButtonClass}
							onClick={onNext}
						>
							Next
						</button>
					</div>
				)}
			</div>
			{/* clip-path keeps the rounded corners on the video while the card is
				transformed in 3D — overflow + border-radius alone drops them mid-animation. */}
			<div className="relative min-h-48 flex-1 overflow-hidden rounded-[1.5rem] bg-background [clip-path:inset(0_round_1.5rem)] md:min-h-[320px] md:w-[48%] md:flex-none">
				{slide.media ? (
					<SlideMedia media={slide.media} playing={isFront} />
				) : null}
			</div>
		</>
	);
}

/**
 * One-time per release stacked dialog — overview card in front, each feature
 * slide stacked behind it. Explore / Next bring the next card forward.
 */
export function WhatsNewDialog({
	open,
	release,
	onDismiss,
}: {
	open: boolean;
	release: WhatsNewRelease;
	onDismiss: () => void;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const titleId = useId();
	const descriptionId = useId();
	const [mounted, setMounted] = useState(false);
	const [active, setActive] = useState(0);
	const [intro, setIntro] = useState(true);
	const stackRef = useRef<HTMLDivElement>(null);
	const tuning = WHATS_NEW_STACK_TUNING;

	const slideCount = release.slides.length;
	// Overview card plus one card per slide.
	const cardCount = slideCount + 1;
	// Room above the front card for every card stacked behind it.
	const stackTopPx = Math.ceil(stackPeekPx(cardCount - 1, tuning)) + 4;
	// Index 0 is the overview card; slides follow.
	const lastIndex = slideCount;
	const pillLabel = updatePillLabel(release.id);

	useEffect(() => {
		setMounted(true);
	}, []);

	// Pause Lenis and lock the page — `body` overflow alone does not stop smooth scroll.
	useLockDrawerScroll(open);

	useEffect(() => {
		if (!open) return;
		setActive(0);
		setIntro(true);
		const id = window.setTimeout(
			() => setIntro(false),
			introSettleMs(cardCount, tuning),
		);
		return () => {
			window.clearTimeout(id);
			// Re-arm the intro stagger before the next open mounts the cards.
			setIntro(true);
		};
	}, [open, cardCount]);

	const goNext = useCallback(() => {
		setActive((i) => Math.min(i + 1, lastIndex));
	}, [lastIndex]);
	const goBack = useCallback(() => {
		setActive((i) => Math.max(i - 1, 0));
	}, []);

	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (isTypingTarget(e.target)) return;
			if (e.key === "Escape") onDismiss();
			else if (e.key === "ArrowRight") goNext();
			else if (e.key === "ArrowLeft") goBack();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open, onDismiss, goNext, goBack]);

	// Keep keyboard focus on the front card's primary action.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `active` re-runs this so focus follows the new front card
	useEffect(() => {
		if (!open) return;
		const id = window.setTimeout(
			() => {
				stackRef.current
					?.querySelector<HTMLElement>(
						"[data-card-stack-front] [data-card-stack-primary]",
					)
					// Programmatic focus shouldn't paint the keyboard ring on open.
					?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
			},
			intro ? introSettleMs(cardCount, tuning) : 60,
		);
		return () => window.clearTimeout(id);
	}, [open, active, intro, cardCount]);

	if (!mounted) return null;

	const cards: { key: string; body: ReactNode }[] = [
		{
			key: "overview",
			body: (
				<OverviewCardBody
					overview={release.overview}
					pillLabel={pillLabel}
					slideCount={slideCount}
					titleId={titleId}
					descriptionId={descriptionId}
					onClose={onDismiss}
					onExplore={goNext}
				/>
			),
		},
		...release.slides.map((slide, index) => ({
			key: `slide-${slide.title}`,
			body: (
				<SlideCardBody
					slide={slide}
					index={index}
					count={slideCount}
					isFront={active === index + 1}
					fullReleaseHref={release.fullReleaseHref}
					onBack={goBack}
					onNext={goNext}
					onClose={onDismiss}
				/>
			),
		})),
	];

	return createPortal(
		<>
			<AnimatePresence>
				{open ? (
					<motion.div
						key="whats-new-overlay"
						className={OVERLAY_CLASS}
						style={{
							backgroundColor: `rgb(0 0 0 / ${tuning.stack.overlayOpacity})`,
						}}
						initial={{ opacity: 0 }}
						animate={{
							opacity: 1,
							transition: {
								duration: tuning.intro.overlayFade,
								ease: "easeOut",
							},
						}}
						exit={{
							opacity: 0,
							transition: {
								duration: tuning.intro.overlayFade,
								ease: "easeIn",
								// Fade the overlay once the last card has left.
								delay: reduceMotion
									? 0
									: (cardCount - 1) * tuning.close.stagger + 0.12,
							},
						}}
						onClick={onDismiss}
					>
						{/* biome-ignore lint/a11y/useKeyWithClickEvents: click only stops backdrop dismiss; keys handled on window */}
						<div
							ref={stackRef}
							role="dialog"
							aria-modal="true"
							aria-labelledby={titleId}
							aria-describedby={descriptionId}
							className="grid w-full max-w-3xl font-sans"
							style={{
								paddingTop: stackTopPx,
								perspective: tuning.stack.perspective,
								perspectiveOrigin: `50% ${stackTopPx - tuning.stack.vanishAbove}px`,
							}}
							onClick={(e) => e.stopPropagation()}
						>
							{cards.map((card, index) => (
								<StackCard
									key={card.key}
									depth={index - active}
									cardCount={cards.length}
									intro={intro}
									reduceMotion={reduceMotion}
									tuning={tuning}
									contentClassName={WHATS_NEW_CARD_CONTENT_CLASS}
								>
									{card.body}
								</StackCard>
							))}
						</div>
					</motion.div>
				) : null}
			</AnimatePresence>
		</>,
		document.body,
	);
}
