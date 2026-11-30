import { describe, expect, test } from "bun:test";
import type { CompanionActivityMessage } from "../presence/activity-log";
import { DiscordPresenceWriter } from "./presence-writer";

const PLAYING: CompanionActivityMessage = {
	type: "sense-companion:activity",
	service: "netflix",
	activity: {
		name: "Stranger Things",
		details: "Chapter One",
		state: null,
		largeImageKey: "https://image.tmdb.org/poster.jpg",
		largeImageText: "Stranger Things",
		smallImageKey: null,
		smallImageText: null,
		startTimestamp: 1_700_000_000,
		endTimestamp: 1_700_003_600,
		type: 3,
	},
	senseMedia: {
		provider: "netflix",
		kind: "episode",
		title: "Stranger Things",
		season: 4,
		episode: 1,
		positionSec: 30,
		durationSec: 3600,
	},
};

const CLEAR: CompanionActivityMessage = {
	type: "sense-companion:clear",
	service: "netflix",
};

describe("Discord presence writer", () => {
	test("a playing title becomes one SET_ACTIVITY", () => {
		const writer = new DiscordPresenceWriter(42);
		const payload = writer.next(PLAYING, 1_700_000_030_000);
		expect(payload).toMatchObject({
			cmd: "SET_ACTIVITY",
			args: {
				pid: 42,
				activity: {
					type: 3,
					name: "with Sense",
					details: "Stranger Things",
					state: "S4 E1 - Chapter One",
				},
			},
		});
	});

	test("the same title on the next tick is not sent again", () => {
		const writer = new DiscordPresenceWriter(1);
		expect(writer.next(PLAYING, 1_700_000_030_000)).not.toBeNull();
		expect(writer.next(PLAYING, 1_700_000_035_000)).toBeNull();
	});

	test("clear is SET_ACTIVITY without an activity, sent once", () => {
		const writer = new DiscordPresenceWriter(1);
		writer.next(PLAYING, 1_700_000_030_000);
		const cleared = writer.next(CLEAR, 1_700_000_040_000);
		expect(cleared?.cmd).toBe("SET_ACTIVITY");
		expect(cleared?.args).toEqual({ pid: 1 });
		expect(writer.next(CLEAR, 1_700_000_041_000)).toBeNull();
	});

	test("after reset the title is sent again to a fresh session", () => {
		const writer = new DiscordPresenceWriter(1);
		writer.next(PLAYING, 1_700_000_030_000);
		writer.reset();
		expect(writer.next(PLAYING, 1_700_000_035_000)).not.toBeNull();
	});
});
