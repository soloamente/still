import { describe, expect, test } from "bun:test";

import {
	guestAccountRedirect,
	isAccountRequiredPath,
} from "./guest-browse-paths";

describe("guest account paths", () => {
	test("personal pages need an account", () => {
		for (const path of [
			"/diary",
			"/diary/1",
			"/lists",
			"/lists/abc",
			"/watchlist",
			"/quotes",
			"/me",
			"/me/settings",
			"/achievements",
			"/notifications",
			"/chat",
		]) {
			expect(isAccountRequiredPath(path)).toBe(true);
		}
	});

	test("browse pages do not", () => {
		for (const path of ["/home", "/movies/550", "/profile/ada", "/l/abc"]) {
			expect(isAccountRequiredPath(path)).toBe(false);
		}
	});

	test("a signed-out personal URL opens the dialog on home", () => {
		expect(guestAccountRedirect("/diary", false)).toBe("/home?account=1");
		expect(guestAccountRedirect("/home", false)).toBeNull();
		expect(guestAccountRedirect("/diary", true)).toBeNull();
	});

	test("saved needs an account; games browse does not", () => {
		expect(guestAccountRedirect("/saved", false)).toBe("/home?account=1");
		expect(isAccountRequiredPath("/saved")).toBe(true);
		expect(guestAccountRedirect("/games", false)).toBeNull();
		expect(isAccountRequiredPath("/games")).toBe(false);
	});
});
