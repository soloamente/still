import { describe, expect, test } from "bun:test";
import {
	shareImage,
	shareImageMetadataFields,
} from "@/lib/link-previews/share-image";
import type { LinkPreviewManifest } from "@/lib/link-previews/types";
import { CURRENT_WHATS_NEW_RELEASE } from "@/lib/whats-new-releases";
import manifestJson from "../../../og-images.json";

const manifest = manifestJson as LinkPreviewManifest;

describe("shareImage", () => {
	test("returns the saved, versioned PNG for a manifest path", () => {
		const saved = manifest.entries.find((entry) => entry.version);
		if (!saved) return;
		const image = shareImage(saved.path);
		expect(image?.url).toBe(`/og/${saved.id}.png?v=${saved.version}`);
		expect(image?.type).toBe("image/png");
		expect(image?.width).toBe(2400);
		expect(image?.height).toBe(1260);
	});

	test("matches a path with a trailing slash or query", () => {
		const saved = manifest.entries.find(
			(entry) => entry.version && entry.path !== "/",
		);
		if (!saved) return;
		expect(shareImage(`${saved.path}/?ref=abc`)?.url).toContain(saved.id);
	});

	test("returns undefined for a page with no entry", () => {
		expect(shareImage("/no-such-page")).toBeUndefined();
	});
});

describe("shareImageMetadataFields", () => {
	test("falls back to the generated image for a page with no saved file", () => {
		const fields = shareImageMetadataFields("/no-such-page", {
			url: "/og/default",
			alt: "Sense",
		});
		expect(fields.openGraph.images).toEqual([
			{ url: "/og/default", width: 1200, height: 630, alt: "Sense" },
		]);
		expect(fields.twitter).toMatchObject({ card: "summary_large_image" });
	});
});

// New release? Set the title in og-images.json and save the image again in /link-previews.
test("the changelog image carries the title of the latest update", () => {
	const changelog = manifest.entries.find(
		(entry) => entry.path === "/changelog",
	);
	expect(changelog?.title).toBe(CURRENT_WHATS_NEW_RELEASE.slides[0]?.title);
});
