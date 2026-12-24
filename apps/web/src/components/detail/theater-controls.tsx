"use client";

import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@still/ui/components/tooltip";
import { ArrowsExpandDiagonalGlyph18 } from "@still/ui/icons/nucleo-ui/ArrowsExpandDiagonalGlyph18";
import { ArrowsReduceDiagonalGlyph18 } from "@still/ui/icons/nucleo-ui/ArrowsReduceDiagonalGlyph18";
import { MediaPauseGlyph18 } from "@still/ui/icons/nucleo-ui/MediaPauseGlyph18";
import { MediaPlayGlyph18 } from "@still/ui/icons/nucleo-ui/MediaPlayGlyph18";
import { VolumeUpGlyph18 } from "@still/ui/icons/nucleo-ui/VolumeUpGlyph18";
import { VolumeXmarkGlyph18 } from "@still/ui/icons/nucleo-ui/VolumeXmarkGlyph18";
import {
	type ComponentType,
	type CSSProperties,
	type RefObject,
	type SVGProps,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";

import {
	formatPlaybackTime,
	type PlaybackCommand,
	type PlaybackHandle,
	type PlaybackReading,
	playbackCommand,
} from "@/lib/theater-playback";

const READ_EVERY_MS = 250;
const IDLE_MS = 2500;
/** Longest wait between a finger landing and its click. */
const TAP_MS = 600;
const SKIP_SECONDS = 5;
const VOLUME_STEP = 0.1;
/** How long a skip may take to show before the player's own time is believed. */
const SEEK_SETTLE_MS = 1500;

type Glyph = ComponentType<SVGProps<SVGSVGElement>>;

function ControlButton({
	label,
	shortcut,
	isOn,
	icon: Icon,
	onIcon: OnIcon,
	onClick,
	tooltipRoot,
}: {
	label: string;
	shortcut: string;
	/** Shows `onIcon` instead of `icon`; the two blend. */
	isOn: boolean;
	icon: Glyph;
	onIcon: Glyph;
	onClick: () => void;
	/** Inside the dialog: anything outside it sits underneath. */
	tooltipRoot: HTMLElement | null;
}) {
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<button
						type="button"
						aria-label={label}
						aria-keyshortcuts={shortcut}
						onClick={onClick}
						data-on={isOn}
						className="theater-control"
					>
						<Icon aria-hidden className="theater-control-icon" />
						<OnIcon aria-hidden className="theater-control-icon" />
					</button>
				}
			/>
			<TooltipContent portalContainer={tooltipRoot}>
				{label} <span className="opacity-60">{shortcut}</span>
			</TooltipContent>
		</Tooltip>
	);
}

/** A thin line with a native range over it, so keys, touch and readers work. */
function ControlLine({
	label,
	value,
	max,
	step,
	valueText,
	className,
	onInput,
	onCommit,
}: {
	label: string;
	value: number;
	max: number;
	step: number;
	valueText: string;
	className: string;
	onInput: (value: number) => void;
	onCommit?: (value: number) => void;
}) {
	const share = max > 0 ? Math.min(1, value / max) : 0;
	return (
		<span
			className={`theater-line ${className}`}
			style={{ "--share": share } as CSSProperties}
		>
			<span aria-hidden className="theater-line-track">
				<span className="theater-line-fill" />
			</span>
			<span aria-hidden className="theater-line-thumb" />
			<input
				type="range"
				aria-label={label}
				aria-valuetext={valueText}
				min={0}
				max={max || 1}
				step={step}
				value={Math.min(value, max || 1)}
				disabled={max <= 0}
				onChange={(event) => onInput(event.currentTarget.valueAsNumber)}
				onPointerUp={(event) => onCommit?.(event.currentTarget.valueAsNumber)}
				onKeyUp={(event) => onCommit?.(event.currentTarget.valueAsNumber)}
			/>
		</span>
	);
}

/** What the player last said, with a skip shown at once instead of when it lands. */
function usePlaybackReading(handle: PlaybackHandle) {
	const [reading, setReading] = useState<PlaybackReading>(() => handle.read());
	const pendingRef = useRef<{ time: number; until: number } | null>(null);

	const refresh = useCallback(() => {
		const next = handle.read();
		const pending = pendingRef.current;
		if (pending) {
			const hasLanded = Math.abs(next.time - pending.time) < 1;
			if (hasLanded || performance.now() > pending.until) {
				pendingRef.current = null;
			}
		}
		setReading({ ...next, time: pendingRef.current?.time ?? next.time });
	}, [handle]);

	useEffect(() => {
		refresh();
		const timer = window.setInterval(refresh, READ_EVERY_MS);
		return () => window.clearInterval(timer);
	}, [refresh]);

	const seek = useCallback(
		(time: number, isFinal: boolean) => {
			pendingRef.current = { time, until: performance.now() + SEEK_SETTLE_MS };
			setReading((current) => ({ ...current, time }));
			handle.seek(time, isFinal);
		},
		[handle],
	);

	return { reading, seek, refresh };
}

/** A tap that brings the row back must not also press what it lands on. */
function swallowNextClick(root: HTMLElement) {
	const stop = (event: MouseEvent) => {
		event.preventDefault();
		event.stopPropagation();
	};
	root.addEventListener("click", stop, { capture: true, once: true });
	window.setTimeout(
		() => root.removeEventListener("click", stop, { capture: true }),
		TAP_MS,
	);
}

/** Pointing at the row, or using it from the keyboard, keeps it there. */
function isRowInUse(root: HTMLElement): boolean {
	const canHover = window.matchMedia("(hover: hover)").matches;
	return (
		root.querySelector(".theater-controls :focus-visible") !== null ||
		(canHover && root.querySelector(".theater-controls-row:hover") !== null)
	);
}

/** True while nobody has moved, pressed or typed for a moment. */
function useIdle(root: HTMLElement | null, canIdle: boolean): boolean {
	const [isIdle, setIsIdle] = useState(false);

	useEffect(() => {
		if (!root) return;
		let timer = 0;
		let isAsleep = false;
		const wake = (event?: Event) => {
			window.clearTimeout(timer);
			if (
				isAsleep &&
				event?.type === "pointerdown" &&
				(event as PointerEvent).pointerType === "touch"
			) {
				swallowNextClick(root);
			}
			isAsleep = false;
			setIsIdle(false);
			if (!canIdle) return;
			timer = window.setTimeout(() => {
				if (isRowInUse(root)) return;
				isAsleep = true;
				setIsIdle(true);
			}, IDLE_MS);
		};
		wake();
		// `pointerout` too: a YouTube frame says nothing once the pointer is in it.
		const events = [
			"pointermove",
			"pointerdown",
			"pointerout",
			"keydown",
			"focusin",
		];
		for (const name of events) root.addEventListener(name, wake);
		return () => {
			window.clearTimeout(timer);
			for (const name of events) root.removeEventListener(name, wake);
		};
	}, [canIdle, root]);

	return isIdle;
}

function useFullscreen(
	stageRef: RefObject<HTMLDivElement | null>,
	videoRef: RefObject<HTMLVideoElement | null>,
) {
	const [isFullscreen, setIsFullscreen] = useState(false);

	useEffect(() => {
		const update = () => setIsFullscreen(document.fullscreenElement !== null);
		document.addEventListener("fullscreenchange", update);
		return () => document.removeEventListener("fullscreenchange", update);
	}, []);

	const toggle = useCallback(() => {
		const report = (error: unknown) =>
			console.error("[theater] full screen refused", error);
		if (document.fullscreenElement) {
			document.exitFullscreen().catch(report);
			return;
		}
		if (document.fullscreenEnabled) {
			stageRef.current?.requestFullscreen().catch(report);
			return;
		}
		// iPhones only let the video itself fill the screen.
		const video = videoRef.current as
			| (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
			| null;
		video?.webkitEnterFullscreen?.();
	}, [stageRef, videoRef]);

	return { isFullscreen, toggle };
}

function focusedKind(
	target: EventTarget | null,
): "button" | "slider" | "other" {
	if (target instanceof HTMLButtonElement) return "button";
	return target instanceof HTMLInputElement ? "slider" : "other";
}

/**
 * One quiet row along the bottom of the picture: play, time, progress, sound,
 * full screen. It fades while the video plays and nobody moves. The strip it
 * sits in still feels the pointer then, which is how it comes back over a
 * YouTube frame.
 */
export function TheaterControls({
	handle,
	root,
	stageRef,
	videoRef,
	isEmbed,
	isHidden,
}: {
	handle: PlaybackHandle;
	/** The theater dialog: where movement and keys count, and tooltips live. */
	root: HTMLElement | null;
	stageRef: RefObject<HTMLDivElement | null>;
	videoRef: RefObject<HTMLVideoElement | null>;
	/** YouTube draws its logo and links where the row sits while paused. */
	isEmbed: boolean;
	isHidden: boolean;
}) {
	const { reading, seek, refresh } = usePlaybackReading(handle);
	const { isPaused, time, duration, volume } = reading;
	const { isFullscreen, toggle: toggleFullscreen } = useFullscreen(
		stageRef,
		videoRef,
	);
	const isIdle = useIdle(root, !isPaused);
	const isMuted = volume === 0;
	// iPhones can only fill the screen with a video of ours, not a frame.
	const canFullscreen = !isEmbed || document.fullscreenEnabled;

	const run = useCallback(
		(command: PlaybackCommand) => {
			const now = handle.read();
			if (command === "fullscreen") toggleFullscreen();
			if (command === "toggle") {
				if (now.isPaused) handle.play();
				else handle.pause();
			}
			if (command === "mute") handle.setMuted(now.volume > 0);
			if (command === "louder" || command === "quieter") {
				const step = command === "louder" ? VOLUME_STEP : -VOLUME_STEP;
				handle.setVolume(Math.min(1, Math.max(0, now.volume + step)));
			}
			if (command === "back" || command === "forward") {
				const step = command === "forward" ? SKIP_SECONDS : -SKIP_SECONDS;
				seek(Math.min(now.duration, Math.max(0, now.time + step)), true);
			}
			refresh();
		},
		[handle, refresh, seek, toggleFullscreen],
	);

	useEffect(() => {
		if (!root) return;
		const onKeyDown = (event: KeyboardEvent) => {
			const command = playbackCommand(event, focusedKind(event.target));
			if (!command) return;
			event.preventDefault();
			run(command);
		};
		// A click inside a YouTube frame takes the keyboard with it. Take it back,
		// so Escape and the shortcuts keep working.
		const reclaimKeys = () => {
			window.setTimeout(() => {
				if (document.activeElement instanceof HTMLIFrameElement) {
					window.focus();
					root.focus({ preventScroll: true });
				}
			}, 0);
		};
		root.addEventListener("keydown", onKeyDown);
		window.addEventListener("blur", reclaimKeys);
		return () => {
			root.removeEventListener("keydown", onKeyDown);
			window.removeEventListener("blur", reclaimKeys);
		};
	}, [root, run]);

	useEffect(() => {
		if (!root) return;
		root.dataset.idle = String(isIdle);
		return () => {
			delete root.dataset.idle;
		};
	}, [isIdle, root]);

	const clock = formatPlaybackTime(time);
	const total = formatPlaybackTime(duration);
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: a pointer shortcut; the Play button and K do the same.
		// biome-ignore lint/a11y/useKeyWithClickEvents: a pointer shortcut; the Play button and K do the same.
		<div
			className="theater-controls"
			data-hidden={isHidden}
			data-embed={isEmbed}
			data-paused={isPaused}
			inert={isHidden}
			onClick={(event) => {
				if (event.target === event.currentTarget) run("toggle");
				// After a mouse or a finger, keys go back to the whole player: Space
				// plays and pauses instead of pressing the last button again.
				if (event.detail > 0) root?.focus({ preventScroll: true });
			}}
		>
			<div className="theater-controls-row">
				<ControlButton
					label={isPaused ? "Play" : "Pause"}
					shortcut="K"
					isOn={!isPaused}
					icon={MediaPlayGlyph18}
					onIcon={MediaPauseGlyph18}
					onClick={() => run("toggle")}
					tooltipRoot={root}
				/>
				<span className="theater-clock">{clock}</span>
				<ControlLine
					label="Progress"
					className="theater-line-progress"
					value={time}
					max={duration}
					step={0.1}
					valueText={`${clock} of ${total}`}
					onInput={(value) => seek(value, false)}
					onCommit={(value) => seek(value, true)}
				/>
				<span className="theater-clock text-right opacity-60">{total}</span>
				<ControlButton
					label={isMuted ? "Unmute" : "Mute"}
					shortcut="M"
					isOn={isMuted}
					icon={VolumeUpGlyph18}
					onIcon={VolumeXmarkGlyph18}
					onClick={() => run("mute")}
					tooltipRoot={root}
				/>
				<ControlLine
					label="Volume"
					className="theater-line-volume"
					value={volume}
					max={1}
					step={0.05}
					valueText={`${Math.round(volume * 100)}%`}
					onInput={(value) => {
						handle.setVolume(value);
						refresh();
					}}
				/>
				{canFullscreen ? (
					<ControlButton
						label={isFullscreen ? "Exit full screen" : "Full screen"}
						shortcut="F"
						isOn={isFullscreen}
						icon={ArrowsExpandDiagonalGlyph18}
						onIcon={ArrowsReduceDiagonalGlyph18}
						onClick={toggleFullscreen}
						tooltipRoot={root}
					/>
				) : null}
			</div>
		</div>
	);
}
