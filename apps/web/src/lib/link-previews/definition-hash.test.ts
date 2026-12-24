import { describe, expect, test } from "bun:test";

import {
	canonicalJson,
	definitionHash,
	fnv1a32,
	normalizeImage,
	systemForTemplate,
} from "@/lib/link-previews/definition-hash";
import {
	fitsFrame,
	type LinkPreviewEntry,
	type LinkPreviewSystem,
} from "@/lib/link-previews/types";

const SYSTEM: LinkPreviewSystem = {
	template: "plate",
	color: "#000000",
	domain: "example.com",
	font: { family: "Inter", titleWeight: 600, labelWeight: 500 },
	colors: {
		light: { background: "#ffffff", ink: "#111111", label: "#8a8a8a" },
		dark: { background: "#0a0a0a", ink: "#fafafa", label: "#8a8a8a" },
		panel: "#ffffff",
	},
	margin: 56,
	textBottom: 80,
	panelGap: 48,
	panelWidth: 540,
	labelSize: 24,
	labelLineHeight: 1.3,
	labelGap: 48,
	lineHeight: 0.9,
	titleSize: { min: 40, max: 150 },
	maxLines: 4,
};

const ENTRY: LinkPreviewEntry = {
	id: "field-notes",
	path: "/field-notes",
	title: "Field Notes",
	group: "Writing",
	theme: "light",
	image: { src: "og/sources/field-notes.jpg", focus: { x: 0.5, y: 0.5 } },
	version: null,
	savedHash: null,
};

describe("canonicalJson", () => {
	test("sorts keys and drops undefined values", () => {
		expect(canonicalJson({ b: 1, a: { d: undefined, c: 2 } })).toBe(
			'{"a":{"c":2},"b":1}',
		);
	});
});

describe("fnv1a32", () => {
	test("hashes to 8 hex digits", () => {
		expect(fnv1a32("")).toBe("811c9dc5");
		expect(fnv1a32("a")).toBe("e40c292c");
	});
});

describe("definitionHash", () => {
	test("ignores key order and zoom 1", () => {
		const zoomed: LinkPreviewEntry = {
			...ENTRY,
			image: {
				focus: { y: 0.5, x: 0.5 },
				src: "og/sources/field-notes.jpg",
				zoom: 1,
			},
		};
		expect(definitionHash(zoomed, SYSTEM)).toBe(definitionHash(ENTRY, SYSTEM));
	});

	test("changes when the template changes", () => {
		const inset = systemForTemplate(SYSTEM, "inset", SYSTEM.color);
		expect(definitionHash(ENTRY, inset)).not.toBe(
			definitionHash(ENTRY, SYSTEM),
		);
	});

	test("ignores color under a template that does not use it", () => {
		const red = systemForTemplate(SYSTEM, "plate", "#ff0000");
		expect(definitionHash(ENTRY, red)).toBe(definitionHash(ENTRY, SYSTEM));
	});

	test("counts color under Poster", () => {
		const black = systemForTemplate(SYSTEM, "poster", "#000000");
		const red = systemForTemplate(SYSTEM, "poster", "#FF0000");
		expect(definitionHash(ENTRY, red)).not.toBe(definitionHash(ENTRY, black));
	});

	test("a Type only page ignores its kept image", () => {
		const a = { ...ENTRY, layout: "type-only" as const };
		const b = {
			...a,
			image: { src: "og/sources/other.jpg", focus: { x: 0, y: 0 } },
		};
		expect(definitionHash(a, SYSTEM)).toBe(definitionHash(b, SYSTEM));
	});

	test("an Image only page depends on no template or theme", () => {
		const page = { ...ENTRY, layout: "image-only" as const };
		const inset = systemForTemplate(SYSTEM, "inset", undefined);
		expect(definitionHash({ ...page, theme: "dark" }, inset)).toBe(
			definitionHash(page, SYSTEM),
		);
	});
});

describe("normalizeImage", () => {
	test("keeps zoom above 1", () => {
		expect(
			normalizeImage({ src: "a.png", focus: { x: 0, y: 0 }, zoom: 1.5 }),
		).toEqual({ src: "a.png", focus: { x: 0, y: 0 }, zoom: 1.5 });
	});
});

describe("fitsFrame", () => {
	test("accepts the frame shape up to 2400×1260", () => {
		expect(fitsFrame(2400, 1260)).toBe(true);
		expect(fitsFrame(1200, 630)).toBe(true);
	});

	test("refuses larger or misshapen images", () => {
		expect(fitsFrame(4800, 2520)).toBe(false);
		expect(fitsFrame(1200, 700)).toBe(false);
	});
});
