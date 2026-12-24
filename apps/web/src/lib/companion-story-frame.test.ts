import { describe, expect, test } from "bun:test";

import {
	type StoryLayout,
	storyBoxAt,
	storyPictureStyle,
	storyShare,
} from "./companion-story-frame";

const LAYOUT: StoryLayout = {
	width: 1440,
	height: 900,
	diary: { x: 700, y: 170, width: 372, height: 558, radius: 16 },
	status: { x: 720, y: 330, width: 256, height: 256, radius: 20 },
	banner: { x: 0, y: 0, width: 1440, height: 396, radius: 0 },
};

describe("the picture that carries the extension page", () => {
	test("fills the screen, lands in the diary and the status, ends as a banner", () => {
		expect(storyBoxAt(0, LAYOUT)).toMatchObject({ x: 0, y: 0, width: 1440 });
		expect(storyBoxAt(0.33, LAYOUT)).toEqual(LAYOUT.diary);
		expect(storyBoxAt(0.63, LAYOUT)).toEqual(LAYOUT.status);
		expect(storyBoxAt(1, LAYOUT)).toEqual(LAYOUT.banner);
	});

	test("is uncropped and unmoved at the start", () => {
		expect(storyPictureStyle(storyBoxAt(0, LAYOUT), LAYOUT)).toEqual({
			transform: "translate(0.00px, 0.00px) scale(1.00000)",
			clipPath: "inset(0.00px 0.00px 0.00px 0.00px round 0.00px)",
		});
	});

	test("always covers its box, whatever the shape", () => {
		for (const box of [LAYOUT.diary, LAYOUT.status, LAYOUT.banner]) {
			const { transform, clipPath } = storyPictureStyle(box, LAYOUT);
			const [x = 0, y = 0, scale = 0] = (
				transform.match(/-?[\d.]+/g) ?? []
			).map(Number);
			const [top = 0, right = 0, bottom = 0, left = 0] = (
				clipPath.match(/-?[\d.]+/g) ?? []
			).map(Number);
			expect(x + left * scale).toBeCloseTo(box.x, 0);
			expect(y + top * scale).toBeCloseTo(box.y, 0);
			expect((1440 - left - right) * scale).toBeCloseTo(box.width, 0);
			expect((900 - top - bottom) * scale).toBeCloseTo(box.height, 0);
		}
	});

	test("the poster has gone before the picture leaves the diary", () => {
		expect(storyShare(0.33, "posterIn")).toBe(1);
		expect(storyShare(0.43, "posterOut")).toBe(1);
		expect(storyShare(0.43, "toStatus")).toBeLessThan(0.1);
	});
});
