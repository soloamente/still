import { describe, expect, test } from "bun:test";
import {
	firstInvalidFieldSelector,
	isCapsLockOn,
	passwordToggleLabel,
} from "./auth-field-a11y";

describe("isCapsLockOn", () => {
	test("returns true when the event reports Caps Lock", () => {
		const event = { getModifierState: (key: string) => key === "CapsLock" };
		expect(isCapsLockOn(event)).toBe(true);
	});

	test("returns false when Caps Lock is off", () => {
		expect(isCapsLockOn({ getModifierState: () => false })).toBe(false);
	});

	test("returns false for synthetic events without getModifierState", () => {
		expect(isCapsLockOn({})).toBe(false);
	});
});

describe("passwordToggleLabel", () => {
	test("offers to show when hidden", () => {
		expect(passwordToggleLabel(false)).toBe("Show password");
	});

	test("offers to hide when visible", () => {
		expect(passwordToggleLabel(true)).toBe("Hide password");
	});
});

describe("firstInvalidFieldSelector", () => {
	test("targets enabled invalid inputs only", () => {
		expect(firstInvalidFieldSelector).toBe(
			'input[aria-invalid="true"]:not([disabled])',
		);
	});
});
