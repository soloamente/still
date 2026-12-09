import type { SocialProviderId } from "@/lib/social-sign-in";
import { stillApiOrigin } from "@/lib/still-api-origin";

export type DeviceKind = "laptop" | "desktop" | "phone" | "tablet" | "unknown";

export type SecurityDevice = {
	id: string;
	current: boolean;
	kind: DeviceKind;
	label: string;
	city: string | null;
	country: string | null;
	lastActiveAt: string;
	createdAt: string;
};

export type SignInMethodTile = {
	id: SocialProviderId;
	linkedAt: string | null;
	canRemove: boolean;
};

export type MeSecurityResponse = {
	devices: SecurityDevice[];
	methods: {
		providers: SignInMethodTile[];
		hasPassword: boolean;
		passkeyCount: number;
	};
};

export type SecurityActionResult =
	| { ok: true }
	| { ok: false; message: string };

async function readErrorMessage(
	res: Response,
	fallback: string,
): Promise<string> {
	const text = (await res.text().catch(() => "")).trim();
	try {
		const parsed = JSON.parse(text) as { message?: unknown };
		if (typeof parsed.message === "string") return parsed.message;
	} catch {
		// Elysia often returns plain-text error bodies.
	}
	return text || fallback;
}

async function deleteSecurity(
	path: string,
	fallback: string,
): Promise<SecurityActionResult> {
	const res = await fetch(`${stillApiOrigin()}/api/me/security${path}`, {
		method: "DELETE",
		credentials: "include",
	});
	if (res.ok) return { ok: true };
	return { ok: false, message: await readErrorMessage(res, fallback) };
}

/** Devices + sign-in methods for Settings → Security; `null` when signed out or failing. */
export async function fetchMeSecurity(): Promise<MeSecurityResponse | null> {
	const res = await fetch(`${stillApiOrigin()}/api/me/security`, {
		credentials: "include",
	});
	if (!res.ok) return null;
	return (await res.json()) as MeSecurityResponse;
}

export function signOutDevice(id: string): Promise<SecurityActionResult> {
	return deleteSecurity(
		`/devices/${encodeURIComponent(id)}`,
		"Couldn't sign out that device.",
	);
}

export function signOutOtherDevices(): Promise<SecurityActionResult> {
	return deleteSecurity("/devices", "Couldn't sign out your other devices.");
}

export function disconnectSteam(): Promise<SecurityActionResult> {
	return deleteSecurity("/steam", "Couldn't disconnect Steam.");
}

/** Full-page hop: Steam's connect flow goes to Steam and back to Security. */
export function steamConnectHref(): string {
	return `${stillApiOrigin()}/api/games/steam/connect?return=security`;
}
