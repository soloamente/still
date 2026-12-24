import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";

import {
	COMPANION_DISCORD_HELPER,
	COMPANION_EXAMPLE,
	COMPANION_FAQ_ITEMS,
	COMPANION_SERVICES,
	COMPANION_SETUP,
} from "./companion-page-copy";

const PUBLIC_DIR = join(import.meta.dir, "../../public");

describe("companion-page-copy", () => {
	test("shows only the services the extension supports, with their files", () => {
		expect(COMPANION_SERVICES.map((item) => item.service)).toEqual([
			"Netflix",
			"Disney+",
			"Prime Video",
			"Apple TV+",
			"HBO Max",
		]);
		const sites = COMPANION_FAQ_ITEMS.find((item) => item.id === "sites");
		for (const item of COMPANION_SERVICES) {
			expect(sites?.answer).toContain(item.service);
			expect(existsSync(join(PUBLIC_DIR, item.logoSrc))).toBe(true);
		}
	});

	test("says that it looks at other sites as well", () => {
		const other = COMPANION_FAQ_ITEMS.find((item) => item.id === "other-sites");
		expect(other?.answer).toContain("eight minutes");
	});

	test("the large picture has its file", () => {
		expect(existsSync(join(PUBLIC_DIR, COMPANION_EXAMPLE.widePicture))).toBe(
			true,
		);
	});

	test("Discord setup asks for the Windows helper, honestly", () => {
		const discordStep = COMPANION_SETUP.steps.find(
			(step) => step.id === "discord",
		);
		expect(discordStep?.body).toContain("Sense Discord Helper");
		const allSetupCopy = JSON.stringify(COMPANION_SETUP).toLowerCase();
		expect(allSetupCopy).not.toContain("no separate helper");
		expect(COMPANION_DISCORD_HELPER.anchorId).toBe("discord-helper");
		expect(COMPANION_DISCORD_HELPER.downloadLabel).toContain("Windows");
		expect(COMPANION_DISCORD_HELPER.smartScreenNote).toContain("Run anyway");
		const discordFaq = COMPANION_FAQ_ITEMS.find(
			(item) => item.id === "discord-required",
		);
		expect(discordFaq?.answer).toContain("Sense Discord Helper");
	});

	test("setup has three steps and FAQ answers", () => {
		expect(COMPANION_SETUP.steps).toHaveLength(3);
		expect(COMPANION_FAQ_ITEMS.length).toBeGreaterThanOrEqual(4);
		for (const item of COMPANION_FAQ_ITEMS) {
			expect(item.question.length).toBeGreaterThan(0);
			expect(item.answer.length).toBeGreaterThan(20);
		}
	});
});
