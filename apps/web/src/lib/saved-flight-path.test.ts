import { describe, expect, test } from "bun:test";

import {
	buildSavedFlightPath,
	FLIGHT_POSTER_HEIGHT,
	FLIGHT_POSTER_WIDTH,
} from "./saved-flight-path";

const origin = { x: 300, y: 900 };
const target = { x: 1800, y: 40 };

function centres(path: ReturnType<typeof buildSavedFlightPath>) {
	return path.keyframes.map((frame) => {
		const match = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(
			String(frame.transform),
		);
		return {
			x: Number(match?.[1]) + FLIGHT_POSTER_WIDTH / 2,
			y: Number(match?.[2]) + FLIGHT_POSTER_HEIGHT / 2,
		};
	});
}

describe("buildSavedFlightPath", () => {
	test("starts at the tap and ends on the button, invisible at both ends", () => {
		const path = buildSavedFlightPath(origin, target);
		const points = centres(path);

		expect(points[0]).toEqual(origin);
		expect(points.at(-1)).toEqual(target);
		expect(path.keyframes[0]?.opacity).toBe(0);
		expect(path.keyframes.at(-1)?.opacity).toBe(0);
	});

	test("never jumps: speed changes gradually from one sample to the next", () => {
		const points = centres(buildSavedFlightPath(origin, target));
		const speeds = points
			.slice(1)
			.map((p, i) =>
				Math.hypot(p.x - (points[i]?.x ?? 0), p.y - (points[i]?.y ?? 0)),
			);
		const peak = Math.max(...speeds);
		const changes = speeds
			.slice(1)
			.map((speed, i) => Math.abs(speed - (speeds[i] ?? 0)));

		expect(Math.max(...changes)).toBeLessThan(peak * 0.2);
	});

	test("is clearly on its way within the first quarter second", () => {
		const path = buildSavedFlightPath(origin, target);
		const early = centres(path)[Math.round((250 / path.durationMs) * 60)];

		expect(origin.y - (early?.y ?? origin.y)).toBeGreaterThan(80);
	});

	test("takes longer over longer distances, within limits", () => {
		const near = buildSavedFlightPath({ x: 1700, y: 200 }, target);
		const far = buildSavedFlightPath(origin, target);

		expect(near.durationMs).toBeLessThan(far.durationMs);
		expect(near.durationMs).toBeGreaterThanOrEqual(850);
		expect(far.durationMs).toBeLessThanOrEqual(1200);
		expect(far.arriveMs).toBeLessThan(far.durationMs);
	});
});
