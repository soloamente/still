import { afterEach, describe, expect, test } from "bun:test";

import { senseToaster, toast, toastData, undoNewestToast } from "./toast";
import { toastReadTime } from "./toast-read-time";

const live = () => senseToaster.toasts();
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

afterEach(() => toast.dismiss());

describe("toastReadTime", () => {
	test("keeps a short message for at least four seconds", () => {
		expect(toastReadTime("Link copied", "success")).toBe(4000);
	});

	test("grows with the text and stops at ten seconds", () => {
		expect(toastReadTime("a".repeat(100))).toBe(7300);
		expect(toastReadTime("a".repeat(400))).toBe(10_000);
	});

	test("gives errors half as long again", () => {
		expect(toastReadTime("Couldn't save", "error")).toBe(6000);
	});

	test("keeps a loading toast until the work is done", () => {
		expect(toastReadTime("Uploading", "loading")).toBe(
			Number.POSITIVE_INFINITY,
		);
	});

	test("gives a toast with an action at least six seconds", () => {
		expect(toastReadTime("Saved", "success", true)).toBe(6000);
	});

	test("gives an error with an action nine seconds, then lets it go", () => {
		expect(toastReadTime("Couldn't save", "error", true)).toBe(9000);
	});
});

describe("toast", () => {
	test("merges a repeated message into one toast with a count", () => {
		toast.success("Link copied", { icon: "link" });
		toast.success("Link copied", { icon: "link" });
		toast.success("Link copied", { icon: "link" });
		expect(live()).toHaveLength(1);
		expect(toastData(live()[0]).count).toBe(3);
	});

	test("does not merge a different type or a toast with an action", () => {
		toast.success("Saved");
		toast.error("Saved");
		toast.success("Saved", { action: { label: "Open", onClick: () => {} } });
		expect(live()).toHaveLength(3);
	});

	test("updates the toast that has the same id in place", () => {
		toast.loading("Syncing Steam", { id: "steam" });
		toast.success("Steam synced", { id: "steam" });
		expect(live()).toHaveLength(1);
		expect(live()[0]?.title).toBe("Steam synced");
		expect(toastData(live()[0]).duration).toBe(4000);
	});

	test("drops the old description and action when an id is reused", () => {
		toast.error("Couldn't sync", {
			id: "steam",
			description: "Steam is offline.",
			action: { label: "Retry", onClick: () => {} },
		});
		toast.success("Steam synced", { id: "steam" });
		expect(live()[0]?.description).toBeUndefined();
		expect(live()[0]?.action).toBeUndefined();
	});

	test("turns a promise toast into its result, still one toast", async () => {
		await toast.promise(
			() => Promise.resolve(3),
			{
				loading: "Importing",
				success: (count) => `${count} films imported`,
				error: "Couldn't import",
			},
			{ minLoadingMs: 0 },
		);
		await settle();
		expect(live()).toHaveLength(1);
		expect(live()[0]?.title).toBe("3 films imported");
		expect(live()[0]?.type).toBe("success");
	});

	test("rejects with the work's error after showing it", async () => {
		const failing = toast.promise(
			() => Promise.reject(new Error("offline")),
			{ loading: "Importing", success: "Imported", error: "Couldn't import" },
			{ minLoadingMs: 0 },
		);
		await expect(failing).rejects.toThrow("offline");
		await settle();
		expect(live()[0]?.type).toBe("error");
	});
});

describe("toast.undoable", () => {
	test("runs undo once and says what came back", async () => {
		let undone = 0;
		toast.undoable("Heat removed from your watchlist", {
			undo: () => {
				undone += 1;
			},
			undone: "Heat is back on your watchlist",
		});
		expect(undoNewestToast()).toBe(true);
		expect(undoNewestToast()).toBe(false);
		await settle();
		expect(undone).toBe(1);
		expect(live()[0]?.title).toBe("Heat is back on your watchlist");
		expect(live()[0]?.action).toBeUndefined();
	});

	test("says so when the undo fails", async () => {
		toast.undoable("Heat removed from your watchlist", {
			undo: () => Promise.reject(new Error("offline")),
			failed: "Couldn't put Heat back. Try again.",
		});
		undoNewestToast();
		await settle();
		expect(live()[0]?.type).toBe("error");
		expect(live()[0]?.title).toBe("Couldn't put Heat back. Try again.");
	});

	test("reports nothing to undo when no toast offers it", () => {
		toast.success("Saved");
		expect(undoNewestToast()).toBe(false);
	});
});

describe("toast about a title", () => {
	const art = { title: "Dune: Part Two", posterUrl: "/dune.jpg" };

	test("leads with the title and says what happened underneath", () => {
		toast.success("Added to your diary", { art, score: 8.5 });
		expect(live()[0]?.title).toBe("Dune: Part Two");
		expect(live()[0]?.description).toBe("Added to your diary");
		expect(toastData(live()[0]).score).toBe(8.5);
	});

	test("falls back to the message when the title is blank", () => {
		toast.success("Added to your diary", { art: { title: " " } });
		expect(live()[0]?.title).toBe("Added to your diary");
		expect(toastData(live()[0]).art).toBeUndefined();
	});

	test("keeps two titles apart but counts the same one twice", () => {
		toast.success("Added to your watchlist", { art });
		toast.success("Added to your watchlist", { art: { title: "Heat" } });
		toast.success("Added to your watchlist", { art });
		expect(live()).toHaveLength(2);
	});

	test("undoing a removal keeps the poster and clears the removed look", async () => {
		toast.undoable("Removed from your watchlist", {
			undo: () => {},
			undone: "Back on your watchlist",
			art,
			isRemoval: true,
		});
		expect(toastData(live()[0]).isRemoval).toBe(true);
		undoNewestToast();
		await settle();
		expect(live()[0]?.description).toBe("Back on your watchlist");
		expect(toastData(live()[0]).art).toEqual(art);
		expect(toastData(live()[0]).isRemoval).toBeUndefined();
	});
});

describe("retrying from a toast", () => {
	test("holds the countdown while it runs and restarts it on failure", async () => {
		let fail = (_: Error): void => {};
		toast.error("Couldn't publish your review", {
			action: {
				label: "Retry",
				onClick: () =>
					new Promise<void>((_, reject) => {
						fail = reject;
					}),
			},
		});
		const { duration } = toastData(live()[0]);

		const run = Promise.resolve(
			live()[0]?.action?.onAction?.({} as never, {} as never),
		);
		expect(toastData(live()[0]).duration).toBe(Number.POSITIVE_INFINITY);

		fail(new Error("offline"));
		await run.catch(() => {});
		expect(toastData(live()[0]).duration).toBe(duration);
	});
});
