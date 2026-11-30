import { describe, expect, test } from "bun:test";
import {
	DISCORD_HELPER_DOWNLOAD_URL,
	discordStatusCopy,
	discordStatusTone,
	routeDiscordPublish,
	routeDiscordStatus,
} from "./native-host";
import type { NativeDiscordStatus } from "./native-port";

const CLEAR = { type: "sense-companion:clear" as const, service: "Sense" };

function routes(nativeStatus: NativeDiscordStatus, nativeOk: boolean) {
	const websocket: unknown[] = [];
	return {
		websocket,
		native: {
			publish: () => nativeOk,
			status: async () => nativeStatus,
		},
		publishWebsocket: async (message: unknown) => {
			websocket.push(message);
			return false;
		},
	};
}

describe("Discord routing", () => {
	test("the helper gets playback, and the websocket stays out of it", () => {
		const route = routes("connected", true);
		routeDiscordPublish(CLEAR, route);
		expect(route.websocket).toEqual([]);
	});

	test("without the helper, playback falls back to the websocket", () => {
		const route = routes("no-helper", false);
		routeDiscordPublish(CLEAR, route);
		expect(route.websocket).toEqual([CLEAR]);
	});

	test("status trusts the helper when it is installed", async () => {
		const asked: string[] = [];
		const websocketStatus = async () => {
			asked.push("websocket");
			return "refused" as const;
		};
		expect(
			await routeDiscordStatus({
				native: routes("connected", true).native,
				websocketStatus,
			}),
		).toBe("connected");
		expect(
			await routeDiscordStatus({
				native: routes("closed", true).native,
				websocketStatus,
			}),
		).toBe("closed");
		expect(asked).toEqual([]);
	});

	test("without the helper, a refused websocket asks for the helper", async () => {
		expect(
			await routeDiscordStatus({
				native: routes("no-helper", false).native,
				websocketStatus: async () => "refused",
			}),
		).toBe("no-helper");
		// Discord closed is still the more useful thing to say.
		expect(
			await routeDiscordStatus({
				native: routes("no-helper", false).native,
				websocketStatus: async () => "closed",
			}),
		).toBe("closed");
		expect(
			await routeDiscordStatus({
				native: routes("no-helper", false).native,
				websocketStatus: async () => "connected",
			}),
		).toBe("connected");
	});

	test("a missing helper is red and says what to install", () => {
		expect(discordStatusTone("no-helper")).toBe("disconnected");
		expect(discordStatusCopy("no-helper")).toContain("Discord helper");
	});

	test("the helper download lives on the public Companion page", () => {
		expect(DISCORD_HELPER_DOWNLOAD_URL).toBe(
			"https://sense.fans/companion#discord-helper",
		);
	});
});
