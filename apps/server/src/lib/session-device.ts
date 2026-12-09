import Bowser from "bowser";

export type DeviceKind = "laptop" | "desktop" | "phone" | "tablet" | "unknown";

export type DeviceDescription = { kind: DeviceKind; label: string };

const UNKNOWN_DEVICE: DeviceDescription = {
	kind: "unknown",
	label: "Unknown device",
};

/** The Sense iOS app sends `Sense/<version> (iPhone|iPad; …)`. */
const SENSE_APP_PATTERN = /^Sense\/[\d.]+ \((iPhone|iPad)/;

/** Bowser OS names → the names patrons know. */
const OS_LABELS: Record<string, string> = {
	"Chrome OS": "ChromeOS",
};

function kindFor(platformType: string | undefined, osName: string): DeviceKind {
	if (platformType === "mobile") return "phone";
	if (platformType === "tablet") return "tablet";
	// A laptop and a desktop can't be told apart; the laptop drawing is the friendlier guess.
	if (osName === "Windows" || osName === "macOS") return "laptop";
	return "desktop";
}

/** Settings → Security card title and drawing, from a session's user agent. */
export function describeDevice(
	userAgent: string | null | undefined,
): DeviceDescription {
	const ua = userAgent?.trim();
	if (!ua) return UNKNOWN_DEVICE;

	const senseApp = SENSE_APP_PATTERN.exec(ua);
	if (senseApp) {
		const model = senseApp[1] as "iPhone" | "iPad";
		return {
			kind: model === "iPad" ? "tablet" : "phone",
			label: `Sense app on ${model}`,
		};
	}

	const parsed = Bowser.parse(ua);
	const browser = parsed.browser.name;
	const osName = parsed.os.name;
	if (!browser || !osName) return UNKNOWN_DEVICE;

	const model = parsed.platform.model;
	// iOS reads better by model ("Safari on iPhone") than by OS name.
	const where =
		osName === "iOS" && (model === "iPhone" || model === "iPad")
			? model
			: (OS_LABELS[osName] ?? osName);
	return {
		kind: kindFor(parsed.platform.type, osName),
		label: `${browser} on ${where}`,
	};
}
