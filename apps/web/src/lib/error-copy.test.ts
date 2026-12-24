import { describe, expect, test } from "bun:test";

import { errorCopy } from "./error-copy";

describe("errorCopy", () => {
	test("keeps a message Sense wrote", () => {
		expect(errorCopy(new Error("Image must be 4MB or smaller"), "x")).toBe(
			"Image must be 4MB or smaller",
		);
	});

	test("replaces browser errors with the fallback", () => {
		const fallback = "Couldn't upload the cover";
		expect(errorCopy(new TypeError("Failed to fetch"), fallback)).toBe(
			fallback,
		);
		expect(errorCopy(new DOMException("aborted", "AbortError"), fallback)).toBe(
			fallback,
		);
	});

	test("uses the fallback for empty messages and other values", () => {
		expect(errorCopy(new Error(""), "Couldn't save")).toBe("Couldn't save");
		expect(errorCopy("offline", "Couldn't save")).toBe("Couldn't save");
	});
});
