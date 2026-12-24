"use client";

import IconBookmarkFilled from "@still/ui/icons/bookmark-filled";
import IconCircleXmarkFill from "@still/ui/icons/circle-xmark-fill";
import IconHeartFilled from "@still/ui/icons/heart-filled";
import IconLinkFill from "@still/ui/icons/link-fill";
import {
	Toast,
	ToastAction,
	type ToastData,
	ToastDescription,
	ToastTitle,
	type ToastType,
} from "@ui-sdk/react/toast";
import { Info, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import {
	type CSSProperties,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

import { StillAnimateRatingNumber } from "@/components/ui/still-animate-rating-number";
import {
	type SenseToastArt,
	type SenseToastIcon,
	toastData,
} from "@/lib/toast";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";

const RESIZE_MS = 420;
const RESIZE_EASE = "cubic-bezier(0.3, 1.3, 0.4, 1)";

const TYPE_MARKS: Record<ToastType, ReactNode> = {
	default: null,
	success: (
		<svg aria-hidden="true" viewBox="0 0 20 20" className="sense-toast-check">
			<path d="M4.5 10.5 8.5 14.5 15.5 6" pathLength="1" />
		</svg>
	),
	error: <IconCircleXmarkFill />,
	warning: <TriangleAlert strokeWidth={2.5} />,
	info: <Info strokeWidth={2.5} />,
	loading: <span className="sense-toast-spinner" />,
};

const ICON_MARKS: Record<SenseToastIcon, ReactNode> = {
	heart: <IconHeartFilled />,
	bookmark: <IconBookmarkFilled />,
	link: <IconLinkFill />,
};

/** The pill glides to its new width when the message inside it changes. */
function useTrackResize(version: number, isStill: boolean, isFront: boolean) {
	const trackRef = useRef<HTMLSpanElement>(null);
	const widthRef = useRef(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs once per message
	useLayoutEffect(() => {
		const track = trackRef.current;
		if (!track) return;
		const width = track.offsetWidth;
		const overhang = (width - widthRef.current) / 2;
		if (widthRef.current && overhang && !isStill) {
			track.animate(
				{ left: [`${overhang}px`, "0px"], right: [`${overhang}px`, "0px"] },
				{ duration: RESIZE_MS, easing: RESIZE_EASE },
			);
		}
		widthRef.current = width;
	}, [version]);
	// The front toast tells the ones behind it how wide they may look.
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new message can change the width
	useLayoutEffect(() => {
		const track = trackRef.current;
		if (!track || !isFront) return;
		track
			.closest<HTMLElement>(".sense-toaster")
			?.style.setProperty("--toast-front-width", `${track.offsetWidth}px`);
	}, [isFront, version]);
	return trackRef;
}

/** Poster lean follows the pointer; the rect is read once, on enter. */
function usePosterLean() {
	const rectRef = useRef<DOMRect | null>(null);
	return {
		onPointerEnter: (event: PointerEvent<HTMLElement>) => {
			rectRef.current = event.currentTarget.getBoundingClientRect();
		},
		onPointerMove: (event: PointerEvent<HTMLElement>) => {
			const rect = rectRef.current;
			if (!rect || event.pointerType === "touch") return;
			const x = (event.clientX - rect.left) / rect.width - 0.5;
			event.currentTarget.style.setProperty("--lean", x.toFixed(3));
		},
		onPointerLeave: (event: PointerEvent<HTMLElement>) => {
			rectRef.current = null;
			event.currentTarget.style.removeProperty("--lean");
		},
	};
}

function ToastPoster({ art }: { art: SenseToastArt }) {
	return (
		<span aria-hidden="true" className="sense-toast-poster">
			{art.posterUrl ? (
				// biome-ignore lint/performance/noImgElement: already loaded by the page the toast came from
				<img src={art.posterUrl} alt="" width={44} height={66} />
			) : null}
		</span>
	);
}

/** Counts up from zero, so the score lands as the toast does. */
function ToastScore({ score }: { score: number }) {
	const [value, setValue] = useState(0);
	useEffect(() => setValue(score), [score]);
	return (
		<span className="sense-toast-score">
			<span className="sr-only">Rated {score}</span>
			<StillAnimateRatingNumber aria-hidden value={value} />
		</span>
	);
}

function ToastLeading({ item }: { item: ToastData<string> }) {
	const { art } = toastData(item);
	if (art?.posterUrl && item.type !== "error") return <ToastPoster art={art} />;
	return <ToastMark item={item} />;
}

/** Remounts per type and icon, so each change of news replays its own motion. */
function ToastMark({ item }: { item: ToastData<string> }) {
	const icon =
		item.type === "success" || item.type === "default"
			? toastData(item).icon
			: undefined;
	const mark = icon ? ICON_MARKS[icon] : TYPE_MARKS[item.type];
	if (!mark) return null;
	return (
		<span
			key={`${item.type}-${icon ?? ""}`}
			aria-hidden="true"
			className="sense-toast-mark"
			data-icon={icon}
		>
			{mark}
		</span>
	);
}

function ToastButton({
	item,
	isCounting,
}: {
	item: ToastData<string>;
	isCounting: boolean;
}) {
	const router = useRouter();
	const { duration, undo, href } = toastData(item);
	if (!item.action) return null;
	// Undo and Retry are only there for a while; the button shows how long.
	const isTimed =
		Number.isFinite(duration) && (Boolean(undo) || item.type === "error");
	return (
		<ToastAction
			className="sense-toast-action"
			dismiss={item.action.dismiss}
			onAction={href ? () => router.push(href as never) : undefined}
		>
			{isTimed ? (
				<span
					key={item.version}
					aria-hidden="true"
					className="sense-toast-drain"
					style={
						{
							"--drain-duration": `${duration}ms`,
							animationPlayState: isCounting ? "running" : "paused",
						} as CSSProperties
					}
				/>
			) : null}
			<span className="relative">{item.action.label}</span>
		</ToastAction>
	);
}

/** One notification: a Sense pill that opens out of a dot, tinted by its poster. */
export function SenseToast({
	item,
	isCounting,
	isFront,
}: {
	item: ToastData<string>;
	isCounting: boolean;
	isFront: boolean;
}) {
	const { art, count, icon, isRemoval, score } = toastData(item);
	const isStill = usePrefersReducedMotion();
	const trackRef = useTrackResize(item.version, isStill, isFront);
	const lean = usePosterLean();
	const tint = useSearchDialogPeoplePortraitScrimColor(art?.posterUrl);
	const hasPoster = Boolean(art?.posterUrl) && item.type !== "error";

	return (
		<Toast
			className="sense-toast"
			data-poster={hasPoster || undefined}
			data-removed={isRemoval ? "" : undefined}
			style={
				hasPoster && tint ? ({ "--tint": tint } as CSSProperties) : undefined
			}
			{...lean}
		>
			<span ref={trackRef} aria-hidden="true" className="sense-toast-track" />
			<div className="sense-toast-body">
				<ToastLeading item={item} />
				<div key={item.title as string} className="sense-toast-copy">
					<ToastTitle className="sense-toast-title" />
					<ToastDescription className="sense-toast-description" />
				</div>
				{count > 1 ? (
					<span key={count} className="sense-toast-count">
						<span aria-hidden="true">×{count}</span>
						<span className="sr-only">{count} times</span>
					</span>
				) : null}
				{score == null ? null : <ToastScore score={score} />}
				{hasPoster && icon ? <ToastMark item={item} /> : null}
				<ToastButton item={item} isCounting={isCounting} />
			</div>
		</Toast>
	);
}
