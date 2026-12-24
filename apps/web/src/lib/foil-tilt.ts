import {
	type DeviceTilt,
	easeRestTilt,
	foilPositionFromTilt,
} from "@/lib/foil-position";

/**
 * One motion-sensor listener for every foil poster on the page. It never asks
 * for permission: iOS stays silent without a prompt, and a decoration should
 * not trigger one. There the light follows the scroll alone.
 */
const foils = new Set<HTMLElement>();
let rest: DeviceTilt | null = null;
let latest: DeviceTilt | null = null;
let frame = 0;

function paint(): void {
	frame = 0;
	if (!latest) return;
	rest = easeRestTilt(rest, latest);
	const position = foilPositionFromTilt(latest, rest);
	for (const foil of foils) {
		foil.style.setProperty("--foil-x", `${position.x}%`);
		foil.style.setProperty("--foil-y", `${position.y}%`);
	}
}

function handleOrientation(event: DeviceOrientationEvent): void {
	if (event.beta == null || event.gamma == null) return;
	latest = { beta: event.beta, gamma: event.gamma };
	if (frame === 0) frame = requestAnimationFrame(paint);
}

/** Lets phone tilt move this foil's light. Returns the cleanup. */
export function followTilt(foil: HTMLElement): () => void {
	if (!window.matchMedia("(hover: none)").matches) return () => {};
	if (foils.size === 0) {
		window.addEventListener("deviceorientation", handleOrientation);
	}
	foils.add(foil);
	return () => {
		foils.delete(foil);
		if (foils.size > 0) return;
		window.removeEventListener("deviceorientation", handleOrientation);
		cancelAnimationFrame(frame);
		frame = 0;
		rest = null;
		latest = null;
	};
}
