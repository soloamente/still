import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import {
	isDocumentHidden,
	startVisiblePoll,
	watchHiddenFor,
} from "./document-visibility";

/** Minimal `document` stand-in: a `hidden` flag plus visibilitychange listeners. */
function installFakeDocument() {
	const listeners = new Set<() => void>();
	const fake = {
		hidden: false,
		addEventListener: (type: string, listener: () => void) => {
			if (type === "visibilitychange") listeners.add(listener);
		},
		removeEventListener: (type: string, listener: () => void) => {
			if (type === "visibilitychange") listeners.delete(listener);
		},
		setHidden(hidden: boolean) {
			fake.hidden = hidden;
			for (const listener of listeners) listener();
		},
		listenerCount: () => listeners.size,
	};
	(globalThis as { document?: unknown }).document = fake;
	return fake;
}

describe("document-visibility", () => {
	let originalDocument: unknown;

	beforeEach(() => {
		originalDocument = (globalThis as { document?: unknown }).document;
	});

	afterEach(() => {
		(globalThis as { document?: unknown }).document = originalDocument;
	});

	test("isDocumentHidden is false without a document (server render)", () => {
		(globalThis as { document?: unknown }).document = undefined;
		expect(isDocumentHidden()).toBe(false);
	});

	test("poll skips hidden ticks and catches up once on return", async () => {
		const fake = installFakeDocument();
		let calls = 0;
		const stop = startVisiblePoll(() => {
			calls += 1;
		}, 20);

		await new Promise((resolve) => setTimeout(resolve, 30));
		expect(calls).toBe(1);

		fake.setHidden(true);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(calls).toBe(1);

		fake.setHidden(false);
		expect(calls).toBe(2);

		stop();
		expect(fake.listenerCount()).toBe(0);
	});

	test("watchHiddenFor fires only after the tab stays hidden past the grace", async () => {
		const fake = installFakeDocument();
		const events: string[] = [];
		const stop = watchHiddenFor(30, {
			onHiddenLong: () => events.push("hidden"),
			onVisible: () => events.push("visible"),
		});

		// A quick tab round-trip inside the grace does nothing.
		fake.setHidden(true);
		fake.setHidden(false);
		await new Promise((resolve) => setTimeout(resolve, 40));
		expect(events).toEqual([]);

		fake.setHidden(true);
		await new Promise((resolve) => setTimeout(resolve, 40));
		expect(events).toEqual(["hidden"]);

		fake.setHidden(false);
		expect(events).toEqual(["hidden", "visible"]);

		stop();
		expect(fake.listenerCount()).toBe(0);
	});
});
