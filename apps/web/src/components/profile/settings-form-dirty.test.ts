import { describe, expect, test } from "bun:test";

import {
	changedSettingsText,
	readSettingsTextDraft,
	settingsFormIsDirty,
} from "@/components/profile/settings-form-dirty";

const ada = readSettingsTextDraft({ displayName: "Ada", bio: "Films" });

describe("settingsFormIsDirty", () => {
	test("clean when only surrounding spaces differ", () => {
		expect(
			settingsFormIsDirty({ ...ada, displayName: "Ada " }, ada, false),
		).toBe(false);
	});

	test("edit after save is dirty against the saved text", () => {
		expect(
			settingsFormIsDirty({ ...ada, displayName: "Ada L" }, ada, false),
		).toBe(true);
	});

	test("pending banner or avatar keeps the form dirty", () => {
		expect(settingsFormIsDirty(ada, ada, true)).toBe(true);
	});
});

describe("changedSettingsText", () => {
	test("sends only changed fields, trimmed", () => {
		expect(changedSettingsText({ ...ada, location: " Milan " }, ada)).toEqual({
			location: "Milan",
		});
	});

	test("a cleared field is sent empty, not left out", () => {
		expect(changedSettingsText({ ...ada, bio: "" }, ada)).toEqual({ bio: "" });
	});
});
