import { describe, expect, test } from "bun:test";

import { createSettingsSaveQueue } from "@/lib/settings-save-queue";

type Values = { a: number; b: number };

function setup() {
	const requests: {
		changes: Partial<Values>;
		resolve: () => void;
		reject: (error: Error) => void;
	}[] = [];
	const saved: Partial<Values>[] = [];
	const failed: Partial<Values>[] = [];
	let idle = 0;
	const queue = createSettingsSaveQueue<Values>({
		send: (changes) =>
			new Promise((resolve, reject) => {
				requests.push({ changes, resolve, reject });
			}),
		onSaved: (changes) => saved.push(changes),
		onFailed: (changes) => failed.push(changes),
		onIdle: () => {
			idle += 1;
		},
	});
	return { queue, requests, saved, failed, idleCount: () => idle };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createSettingsSaveQueue", () => {
	test("sends at once, then merges what changed meanwhile into one request", async () => {
		const { queue, requests, saved, idleCount } = setup();
		queue.add({ a: 1 });
		queue.add({ a: 2 });
		queue.add({ b: 3 });
		expect(requests.map((r) => r.changes)).toEqual([{ a: 1 }]);
		requests[0]?.resolve();
		await tick();
		expect(requests[1]?.changes).toEqual({ a: 2, b: 3 });
		expect(idleCount()).toBe(0);
		requests[1]?.resolve();
		await tick();
		expect(saved).toEqual([{ a: 1 }, { a: 2, b: 3 }]);
		expect(idleCount()).toBe(1);
	});

	test("does not report a failure for a value that was already replaced", async () => {
		const { queue, requests, failed } = setup();
		queue.add({ a: 1, b: 1 });
		queue.add({ a: 2 });
		requests[0]?.reject(new Error("no"));
		await tick();
		expect(failed).toEqual([{ b: 1 }]);
		expect(requests[1]?.changes).toEqual({ a: 2 });
	});

	test("waits for a dragged control to settle, and flush sends it early", async () => {
		const { queue, requests } = setup();
		queue.add({ a: 1 }, 1000);
		queue.add({ a: 2 }, 1000);
		expect(requests).toEqual([]);
		expect(queue.isPending("a")).toBe(true);
		queue.flush();
		expect(requests.map((r) => r.changes)).toEqual([{ a: 2 }]);
	});
});
