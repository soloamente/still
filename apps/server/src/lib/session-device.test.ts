import { describe, expect, test } from "bun:test";
import { describeDevice } from "./session-device";

const UA = {
	chromeWindows:
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
	safariIphone:
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
	safariIpad:
		"Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
	chromeAndroid:
		"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
	firefoxLinux:
		"Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
	safariMac:
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
	senseIphone: "Sense/1.0 (iPhone; iOS 18.1) CFNetwork/1568 Darwin/24.1.0",
};

describe("describeDevice", () => {
	test("Chrome on Windows is a laptop", () => {
		expect(describeDevice(UA.chromeWindows)).toEqual({
			kind: "laptop",
			label: "Chrome on Windows",
		});
	});
	test("Safari on iPhone is a phone", () => {
		expect(describeDevice(UA.safariIphone)).toEqual({
			kind: "phone",
			label: "Safari on iPhone",
		});
	});
	test("Safari on iPad is a tablet", () => {
		expect(describeDevice(UA.safariIpad)).toEqual({
			kind: "tablet",
			label: "Safari on iPad",
		});
	});
	test("Chrome on an Android phone", () => {
		expect(describeDevice(UA.chromeAndroid)).toEqual({
			kind: "phone",
			label: "Chrome on Android",
		});
	});
	test("Linux is a desktop", () => {
		expect(describeDevice(UA.firefoxLinux)).toEqual({
			kind: "desktop",
			label: "Firefox on Linux",
		});
	});
	test("macOS is a laptop", () => {
		expect(describeDevice(UA.safariMac)).toEqual({
			kind: "laptop",
			label: "Safari on macOS",
		});
	});
	test("the Sense iOS app gets its own label", () => {
		expect(describeDevice(UA.senseIphone)).toEqual({
			kind: "phone",
			label: "Sense app on iPhone",
		});
	});
	test("missing or junk user agents are unknown", () => {
		expect(describeDevice(null)).toEqual({
			kind: "unknown",
			label: "Unknown device",
		});
		expect(describeDevice("curl/8.4.0")).toEqual({
			kind: "unknown",
			label: "Unknown device",
		});
	});
});
