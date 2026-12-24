import { describe, expect, test } from "bun:test";
import { applyFrame, foilByKey } from "./engine";

/** Just enough of an element for applyFrame: it only writes style properties. */
function fakeCard() {
	const props = new Map<string, string>();
	const card = {
		style: {
			setProperty: (name: string, value: string) => {
				props.set(name, value);
			},
		},
	} as unknown as HTMLElement;
	return { card, props };
}

const FULL_TILT = { x: 1, y: 0 };

describe("applyFrame tile flip", () => {
	test("portraits keep the softened Sense flip by default", () => {
		const { card, props } = fakeCard();
		const foil = foilByKey("holo");
		applyFrame(card, FULL_TILT, FULL_TILT, foil, foil);
		expect(props.get("--tile-invert")).toBe("0.380");
		expect(props.get("--tile-hue")).toBe("240deg");
	});

	test("artwork can opt into the original Vault flip", () => {
		const { card, props } = fakeCard();
		const foil = foilByKey("holo");
		applyFrame(card, FULL_TILT, FULL_TILT, foil, {
			...foil,
			tileFlip: "full",
		});
		expect(props.get("--tile-invert")).toBe("1.000");
		expect(props.get("--tile-hue")).toBe("270deg");
	});

	test("the original flip stays clean below its threshold", () => {
		const { card, props } = fakeCard();
		const foil = foilByKey("holo");
		const nearRest = { x: 0.5, y: 0 };
		applyFrame(card, nearRest, nearRest, foil, { ...foil, tileFlip: "full" });
		expect(props.get("--tile-invert")).toBe("0.000");
	});
});
