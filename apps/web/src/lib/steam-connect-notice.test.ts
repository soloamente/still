import { describe, expect, test } from "bun:test";

import { steamConnectNoticeMessage } from "./steam-connect-notice";

describe("steamConnectNoticeMessage", () => {
	test("explains an already-linked Steam account", () => {
		expect(steamConnectNoticeMessage("already_linked")).toContain(
			"already connected to another Sense account",
		);
	});

	test("says nothing for other values", () => {
		expect(steamConnectNoticeMessage(null)).toBeNull();
		expect(steamConnectNoticeMessage("other")).toBeNull();
	});
});
