import { afterEach, beforeEach, describe, expect, jest, test } from "bun:test";

import { createFrontToastClock } from "./front-toast-clock";

let expired: string[] = [];
const newClock = () => createFrontToastClock((id) => expired.push(id));
const item = (id: string, duration = 4000, version = 1) => ({
	id,
	duration,
	version,
});

beforeEach(() => {
	expired = [];
	jest.useFakeTimers();
});
afterEach(() => {
	jest.useRealTimers();
});

describe("createFrontToastClock", () => {
	test("expires the front toast after its duration", () => {
		const clock = newClock();
		clock.sync([item("a")], true);
		jest.advanceTimersByTime(3999);
		expect(expired).toEqual([]);
		jest.advanceTimersByTime(1);
		expect(expired).toEqual(["a"]);
	});

	test("holds a covered toast's time until it is in front again", () => {
		const clock = newClock();
		clock.sync([item("a")], true);
		jest.advanceTimersByTime(1000);
		clock.sync([item("b", 5000), item("a")], true);
		jest.advanceTimersByTime(5000);
		expect(expired).toEqual(["b"]);
		clock.sync([item("a")], true);
		jest.advanceTimersByTime(2999);
		expect(expired).toEqual(["b"]);
		jest.advanceTimersByTime(1);
		expect(expired).toEqual(["b", "a"]);
	});

	test("leaves at least a second after a pause", () => {
		const clock = newClock();
		clock.sync([item("a")], true);
		jest.advanceTimersByTime(3900);
		clock.sync([item("a")], false);
		jest.advanceTimersByTime(60_000);
		expect(expired).toEqual([]);
		clock.sync([item("a")], true);
		jest.advanceTimersByTime(999);
		expect(expired).toEqual([]);
		jest.advanceTimersByTime(1);
		expect(expired).toEqual(["a"]);
	});

	test("starts over when the toast changes", () => {
		const clock = newClock();
		clock.sync([item("a")], true);
		jest.advanceTimersByTime(3000);
		clock.sync([item("a", 4000, 2)], true);
		jest.advanceTimersByTime(3999);
		expect(expired).toEqual([]);
	});

	test("never expires a toast without an end", () => {
		const clock = newClock();
		clock.sync([item("a", Number.POSITIVE_INFINITY)], true);
		jest.advanceTimersByTime(600_000);
		expect(expired).toEqual([]);
	});

	test("stops when destroyed", () => {
		const clock = newClock();
		clock.sync([item("a")], true);
		clock.destroy();
		jest.advanceTimersByTime(10_000);
		expect(expired).toEqual([]);
	});
});
