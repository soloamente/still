import { type Foil, foilByKey } from "./engine";

/** How the coupon foil moves. A small saving stays put; a deep one wanders. */
export type CouponHoloMotion = "still" | "hover" | "drift";

export interface CouponHoloLook {
	motion: CouponHoloMotion;
	/** 0..1 from the discount. Drives foil strength and how far a live ticket wanders. */
	intensity: number;
	foil: Foil;
	/** Pastel print under the foil. Shared with the tear-off stub so the seam matches. */
	bodyGrad: string;
	/** Seconds between holographic sweeps across the ticket. `null` on a still ticket. */
	sweepSeconds: number | null;
}

/**
 * Bigger discounts get a richer foil and more motion. Under 20% the ticket is a
 * quiet still print; 20–40% only catches light under the pointer; past that it
 * drifts on its own, and the deepest cuts use the fullest materials.
 */
export function couponHoloForSavings(
	savingsPercent: number | null,
): CouponHoloLook {
	const percent =
		savingsPercent != null && savingsPercent > 0 ? savingsPercent : 0;
	const intensity = Math.min(1, percent / 75);
	const key = foilKeyFor(percent);
	const motion = motionFor(percent);
	return {
		motion,
		intensity,
		foil: scaleFoil(foilByKey(key), intensity),
		bodyGrad: bodyGradFor(percent),
		// From one every 7s on a small cut down to one every 4s on the deepest.
		sweepSeconds:
			motion === "still" ? null : Math.round((7 - intensity * 3) * 10) / 10,
	};
}

function foilKeyFor(percent: number): string {
	if (percent < 20) return "brushed";
	if (percent < 40) return "ice";
	if (percent < 60) return "holo";
	if (percent < 75) return "prism";
	return "cosmos";
}

function motionFor(percent: number): CouponHoloMotion {
	if (percent < 20) return "still";
	if (percent < 40) return "hover";
	return "drift";
}

/**
 * The print under the foil. Overlay foils only show colour on a mid-tone
 * ground (on near-white they wash out), so every tier keeps the template's
 * saturation; 40% and up is the original card's pink print exactly.
 */
function bodyGradFor(percent: number): string {
	if (percent < 20) {
		return "linear-gradient(115deg, #ece6df, #ddd5cc, #cfc6bb, #d9d1c6)";
	}
	if (percent < 40) {
		return "linear-gradient(115deg, #d9e8ff, #c2d8fc, #aec6f7, #bccff9)";
	}
	return "linear-gradient(115deg, #ffd9e8, #fcc2dc, #f7aecf, #f9bcc9)";
}

/**
 * Copy a catalog foil, scaled by the discount. At full intensity every factor
 * is exactly 1, so the deepest cuts run the original Vault material; a smaller
 * cut keeps the same layers, just fainter and slower.
 */
function scaleFoil(foil: Foil, intensity: number): Foil {
	const toward = (from: number) => from + (1 - from) * intensity;
	if (intensity >= 1) return { ...foil, layers: [...foil.layers] };
	return {
		...foil,
		parallax: foil.parallax * toward(0.6),
		bloom: foil.bloom * toward(0.6),
		glare: foil.glare * toward(0.5),
		layers: foil.layers.map((layer) => ({
			...layer,
			base: layer.base * toward(0.6),
			gain: layer.gain * toward(0.5),
		})),
	};
}
