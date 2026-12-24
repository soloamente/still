import { describe, expect, test } from "bun:test";

import {
	normalizePresenceStatus,
	resolvePresenceState,
} from "./presence-status";

describe("normalizePresenceStatus", () => {
	test("falls back to online for missing or unknown values", () => {
		for (const raw of [null, undefined, "busy", 1]) {
			expect(normalizePresenceStatus(raw)).toBe("online");
		}
	});

	test("keeps a known choice", () => {
		expect(normalizePresenceStatus("offline")).toBe("offline");
	});
});

describe("resolvePresenceState", () => {
	test("online follows idle detection", () => {
		expect(resolvePresenceState("online", "active")).toBe("active");
		expect(resolvePresenceState("online", "away")).toBe("away");
	});

	test("a chosen status ignores activity", () => {
		for (const activity of ["active", "away"] as const) {
			expect(resolvePresenceState("away", activity)).toBe("away");
			expect(resolvePresenceState("dnd", activity)).toBe("dnd");
			expect(resolvePresenceState("offline", activity)).toBe("offline");
		}
	});
});
