import { stillApiOrigin } from "@/lib/still-api-origin";

export type SteamDiaryStatus = "playing" | "finished" | "dropped";

export type SteamDiaryCandidate = {
	igdbId: number;
	steamAppId: number;
	title: string;
	year: number | null;
	coverUrl: string | null;
	hours: number;
	lastPlayedAt: string | null;
	suggestedStatus: SteamDiaryStatus;
};

export type SteamDiaryImportVisibility =
	| "public"
	| "followers"
	| "friends"
	| "private";

/** One app-open Steam check per browser per local day. */
const STEAM_DIARY_CHECK_KEY = "still:steam-diary-check:v1";

function localDayKey(date: Date = new Date()): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

export function steamDiaryCheckedToday(): boolean {
	try {
		return window.localStorage.getItem(STEAM_DIARY_CHECK_KEY) === localDayKey();
	} catch {
		return false;
	}
}

export function markSteamDiaryCheckedToday(): void {
	try {
		window.localStorage.setItem(STEAM_DIARY_CHECK_KEY, localDayKey());
	} catch {
		// Private mode — the server's 24h sync guard still keeps this cheap.
	}
}

/**
 * Background sync on app open. The server only calls Steam when the last sync
 * is older than a day; either way it answers how many games to ask about.
 */
export async function fetchSteamAutoSync(): Promise<{
	connected: boolean;
	diaryCandidateCount: number;
} | null> {
	try {
		const res = await fetch(`${stillApiOrigin()}/api/games/steam/sync?auto=1`, {
			method: "POST",
			credentials: "include",
			cache: "no-store",
		});
		if (!res.ok) return null;
		const body = (await res.json()) as {
			connected?: boolean;
			diaryCandidateCount?: number;
		};
		return {
			connected: Boolean(body.connected),
			diaryCandidateCount: body.diaryCandidateCount ?? 0,
		};
	} catch {
		return null;
	}
}

export async function fetchSteamDiaryCandidates(): Promise<
	SteamDiaryCandidate[]
> {
	const res = await fetch(`${stillApiOrigin()}/api/games/steam/diary`, {
		credentials: "include",
		cache: "no-store",
	});
	if (!res.ok) throw new Error(`Steam diary HTTP ${res.status}`);
	const body = (await res.json()) as { candidates?: SteamDiaryCandidate[] };
	return body.candidates ?? [];
}

export async function postSteamDiaryImport(input: {
	visibility: SteamDiaryImportVisibility;
	items: { igdbId: number; status: SteamDiaryStatus }[];
	skipIgdbIds: number[];
}): Promise<{ imported: number; skipped: number; failed: number }> {
	const res = await fetch(`${stillApiOrigin()}/api/games/steam/diary`, {
		method: "POST",
		credentials: "include",
		cache: "no-store",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(input),
	});
	if (!res.ok) {
		const text = (await res.text().catch(() => "")).trim();
		let message = text || "Couldn't add these games";
		try {
			const parsed = JSON.parse(text) as { error?: string };
			if (parsed.error) message = parsed.error;
		} catch {
			// Plain-text error body — already in `message`.
		}
		throw new Error(message);
	}
	return (await res.json()) as {
		imported: number;
		skipped: number;
		failed: number;
	};
}
