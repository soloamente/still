"use client";

import {
	animate,
	type MotionStyle,
	type MotionValue,
	motion,
	useDragControls,
	useMotionValue,
	useReducedMotion,
	useTransform,
} from "motion/react";
import {
	type CSSProperties,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

import { musicCoverUrl } from "@/lib/music/music-cover";
import {
	type DockSize,
	type DockStops,
	dockSizeAfterDrag,
} from "@/lib/music/queue-edit";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";
import { useSoftwareGpuRendering } from "@/lib/use-software-gpu-rendering";

const SPRING = { type: "spring", stiffness: 420, damping: 40 } as const;
const SIZES: DockSize[] = ["closed", "small", "full"];
/** Room for the credit under the handle of a closed player. */
const NOTE_PX = 18;

const HANDLE_LABEL: Record<DockSize, string> = {
	closed: "Show player",
	small: "Show queue",
	full: "Show less",
};

const between = (value: number) => Math.min(1, Math.max(0, value));

type Measured = DockStops & {
	/** What stays in view of the closed and of the small player. */
	closedHeight: number;
	smallHeight: number;
};

const UNMEASURED: Measured = {
	closed: 1,
	small: 1,
	full: 0,
	closedHeight: 0,
	smallHeight: 0,
};

/** Lighter than a drawer's: the page beside the player is still being read. */
const BLUR_STEPS = [
	{ blur: 0.5, reach: 1 },
	{ blur: 1, reach: 0.65 },
	{ blur: 1.5, reach: 0.35 },
];

/**
 * The page blurs a little more towards the player. It rides on the tray's edge.
 * A closed player keeps only the faintest step, behind its handle.
 */
function DockBlur({ shown }: { shown: MotionValue<number> }) {
	const isSoftwareGpu = useSoftwareGpuRendering();
	return (
		<div aria-hidden className="player-dock-blur absolute inset-x-0">
			{isSoftwareGpu
				? null
				: BLUR_STEPS.map(({ blur, reach }, index) => (
						<motion.div
							key={blur}
							className="absolute inset-0"
							style={
								{
									"--reach": reach,
									opacity: index === 0 ? 1 : shown,
									backdropFilter: `blur(${blur}px)`,
									WebkitBackdropFilter: `blur(${blur}px)`,
								} as MotionStyle
							}
						/>
					))}
		</div>
	);
}

/** Tells the page how much room the player takes, see `music.css`. */
function usePageRoom(height: number): void {
	useEffect(() => {
		const root = document.documentElement;
		root.style.setProperty("--music-dock-h", `${height}px`);
	}, [height]);
	useEffect(
		() => () => {
			document.documentElement.style.removeProperty("--music-dock-h");
		},
		[],
	);
}

/**
 * The player under the page. The page seems to lift off it, with round lower
 * corners. The handle makes it bigger, smaller, or closes it; closed, only the
 * handle is left, on a fade over the page.
 */
export function PlayerDock({
	coverUrl,
	closedNote,
	queue,
	children,
}: {
	coverUrl: string | null;
	closedNote: string | null;
	queue: ReactNode;
	children: (hide: () => void) => ReactNode;
}) {
	const [size, setSize] = useState<DockSize>("small");
	const [stops, setStops] = useState<Measured>(UNMEASURED);
	const frameRef = useRef<HTMLDivElement>(null);
	const smallRef = useRef<HTMLDivElement>(null);
	const handleRef = useRef<HTMLButtonElement>(null);
	const hasDragged = useRef(false);
	const drag = useDragControls();
	const reduceMotion = useReducedMotion();
	const y = useMotionValue(0);
	const measured = useMotionValue(UNMEASURED);
	const rgb = useSearchDialogPeoplePortraitScrimColor(
		musicCoverUrl(coverUrl, 250),
	);

	/** 0 closed, 1 from halfway to small. */
	const shown = useTransform(() => {
		const { closed, small } = measured.get();
		return between((closed - y.get()) / Math.max(1, (closed - small) * 0.5));
	});
	const hidden = useTransform(() => 1 - shown.get());
	const opened = useTransform(() => {
		const { small } = measured.get();
		return between((small - y.get()) / Math.max(1, small * 0.5));
	});

	const latestSize = useRef(size);
	useLayoutEffect(() => {
		latestSize.current = size;
	}, [size]);

	useLayoutEffect(() => {
		const frame = frameRef.current;
		const small = smallRef.current;
		const handle = handleRef.current;
		if (!frame || !small || !handle) return;
		const measure = () => {
			const reserve = Number.parseFloat(getComputedStyle(frame).paddingBottom);
			const height = frame.offsetHeight;
			const smallHeight = handle.offsetHeight + small.offsetHeight;
			const closedHeight = handle.offsetHeight + (closedNote ? NOTE_PX : 0);
			const next: Measured = {
				full: 0,
				small: Math.max(0, height - reserve - smallHeight),
				closed: height - reserve - closedHeight,
				smallHeight,
				closedHeight,
			};
			measured.set(next);
			setStops(next);
			y.jump(next[latestSize.current]);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(frame);
		observer.observe(small);
		return () => observer.disconnect();
	}, [closedNote, measured, y]);

	usePageRoom(size === "closed" ? stops.closedHeight : stops.smallHeight);

	function go(next: DockSize) {
		setSize(next);
		animate(y, stops[next], reduceMotion ? { duration: 0 } : SPRING);
	}

	function step(by: 1 | -1) {
		const next = SIZES[SIZES.indexOf(size) + by];
		if (next) go(next);
	}

	function startDrag(event: PointerEvent) {
		hasDragged.current = false;
		drag.start(event);
	}

	function onHandleKey(event: KeyboardEvent) {
		if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
		event.preventDefault();
		step(event.key === "ArrowUp" ? 1 : -1);
	}

	return (
		<motion.section
			aria-label="Music player"
			initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 200 }}
			animate={{ opacity: 1, y: 0 }}
			exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 200 }}
			transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
			className="player-dock pointer-events-none fixed inset-x-0 bottom-0 z-[49]"
			style={{ "--music-cover": rgb } as CSSProperties}
		>
			<motion.div
				aria-hidden
				style={{ opacity: hidden }}
				className="player-dock-fade absolute inset-x-0 bottom-0"
			/>
			{/* Toasts stay above the player, and over the list of a full one. */}
			{size === "full" ? null : (
				<div
					key={size}
					data-toast-avoid
					className="player-dock-toasts absolute inset-x-0 bottom-0"
				/>
			)}
			<motion.div
				ref={frameRef}
				drag="y"
				dragControls={drag}
				dragListener={false}
				dragConstraints={{ top: 0, bottom: stops.closed }}
				dragElastic={0.04}
				dragMomentum={false}
				onDragStart={() => {
					hasDragged.current = true;
				}}
				onDragEnd={(_, { velocity }) =>
					go(dockSizeAfterDrag(y.get(), velocity.y, stops))
				}
				style={{ y }}
				className="player-dock-frame relative flex flex-col"
			>
				<DockBlur shown={shown} />
				<motion.div
					aria-hidden
					style={{ opacity: shown }}
					className="player-dock-tray absolute inset-0"
				/>
				<button
					ref={handleRef}
					type="button"
					aria-label={HANDLE_LABEL[size]}
					onPointerDown={startDrag}
					onClick={({ detail }) => {
						// A key press has no detail, and never ends a drag.
						if (detail > 0 && hasDragged.current) return;
						go(size === "small" ? "full" : "small");
					}}
					onKeyDown={onHandleKey}
					className="group/handle pointer-events-auto relative mx-auto flex h-7 w-28 shrink-0 cursor-grab touch-none items-center justify-center rounded-full outline-none active:cursor-grabbing"
				>
					<span className="relative h-1.5 w-11 rounded-full transition-[scale] duration-150 ease-out group-focus-visible/handle:outline-2 group-focus-visible/handle:outline-foreground group-focus-visible/handle:outline-offset-4 [@media(hover:hover)]:group-hover/handle:scale-x-125">
						<motion.span
							style={{ opacity: hidden }}
							className="absolute inset-0 rounded-full bg-foreground/60"
						/>
						<motion.span
							style={{ opacity: shown }}
							className="absolute inset-0 rounded-full bg-foreground/45"
						/>
					</span>
				</button>
				{closedNote ? (
					<motion.p
						aria-hidden={size !== "closed"}
						style={{ opacity: hidden }}
						className="absolute inset-x-0 top-7 text-center text-muted-foreground text-xs"
					>
						{closedNote}
					</motion.p>
				) : null}
				<motion.div
					style={{ opacity: shown }}
					inert={size === "closed"}
					className="player-dock-tone inert:pointer-events-none pointer-events-auto relative flex min-h-0 flex-1 flex-col"
				>
					{/* The row drags too, everywhere it isn't a control. */}
					<div
						ref={smallRef}
						onPointerDown={(event) => {
							const target = event.target as HTMLElement;
							if (!target.closest("button, a, input")) startDrag(event);
						}}
						className="mx-auto w-full max-w-4xl touch-none select-none px-5 pb-4"
					>
						{children(() => go("closed"))}
					</div>
					<motion.div
						style={{ opacity: opened }}
						inert={size !== "full"}
						className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col px-2.5"
					>
						{queue}
					</motion.div>
				</motion.div>
			</motion.div>
		</motion.section>
	);
}
