"use client";

import { Loader4Glyph18 } from "@still/ui/icons/nucleo-ui/Loader4Glyph18";
import { cn } from "@still/ui/lib/utils";
import { useCallback, useEffect, useRef, useState } from "react";
import { SteamDiaryReviewDialog } from "@/components/games/steam-diary-review-dialog";
import { useSettingsForm } from "@/components/profile/settings-form-context";
import {
	SETTINGS_PILL_CLASS,
	SETTINGS_PRIMARY_PILL_CLASS,
	SettingsRow,
	SettingsSwitchRow,
} from "@/components/profile/settings-rows";
import { SyncButton } from "@/components/ui/sync-button";
import { stillApiOrigin } from "@/lib/still-api-origin";
import { toast } from "@/lib/toast";

type SteamReadState = "ok" | "private" | "not_configured" | "unavailable";

type SteamSyncSummary = {
	wishlist: SteamReadState;
	wishlistTotal: number;
	wishlistAdded: number;
	wishlistUnmatched: number;
	library: SteamReadState;
	libraryCount: number;
};

type SteamStatus = {
	connected: boolean;
	lastSyncedAt?: string | null;
	lastSync?: SteamSyncSummary | null;
	/** Played Steam games not in the diary that are waiting for an answer. */
	diaryCandidateCount?: number;
};

function plural(count: number, one: string, many: string): string {
	return `${count} ${count === 1 ? one : many}`;
}

/** Plain lines for the last sync — what came over and what Steam kept private. */
function steamSyncLines(summary: SteamSyncSummary): {
	lines: string[];
	privateNote: string | null;
} {
	const lines: string[] = [];
	if (summary.wishlist === "ok") {
		lines.push(
			summary.wishlistAdded > 0
				? `${plural(summary.wishlistAdded, "game", "games")} added to your Wishlist from ${plural(summary.wishlistTotal, "Steam wishlist game", "Steam wishlist games")}.`
				: `Your Wishlist already has your ${plural(summary.wishlistTotal, "Steam wishlist game", "Steam wishlist games")}.`,
		);
		if (summary.wishlistUnmatched > 0) {
			lines.push(
				`${plural(summary.wishlistUnmatched, "game isn't", "games aren't")} in the Sense catalogue yet. They come over on a later sync.`,
			);
		}
	} else if (summary.wishlist === "unavailable") {
		lines.push("Steam didn't answer for your wishlist. Try again later.");
	}
	if (summary.library === "ok") {
		lines.push(
			`${plural(summary.libraryCount, "game", "games")} from your Steam library saved with playtime.`,
		);
	} else if (summary.library === "unavailable") {
		lines.push("Steam didn't answer for your library. Try again later.");
	}
	const hidden = [
		summary.wishlist === "private" ? "wishlist" : null,
		summary.library === "private" ? "game details" : null,
	].filter((part): part is string => part != null);
	const privateNote =
		hidden.length > 0
			? `Steam showed nothing public for your ${hidden.join(" or ")}. If you have games there, set Game details to Public in your Steam privacy settings, then sync again.`
			: null;
	return { lines, privateNote };
}

function formatSyncedAt(iso: string): string {
	try {
		return new Intl.DateTimeFormat("en", {
			dateStyle: "medium",
			timeStyle: "short",
		}).format(new Date(iso));
	} catch {
		return iso;
	}
}

/** Settings → Connections: link Steam, sync it, and publish reviews on log. */
export function MeSteamConnect() {
	const { values, setValue } = useSettingsForm();
	const [status, setStatus] = useState<SteamStatus | null>(null);
	const [loading, setLoading] = useState(true);
	const [connecting, setConnecting] = useState(false);
	const [syncing, setSyncing] = useState(false);
	const [diaryReviewOpen, setDiaryReviewOpen] = useState(false);
	const autoSyncedRef = useRef(false);

	const refreshStatus = useCallback(async () => {
		setLoading(true);
		try {
			const res = await fetch(`${stillApiOrigin()}/api/games/steam/status`, {
				credentials: "include",
				cache: "no-store",
			});
			if (!res.ok) {
				setStatus({ connected: false });
				return;
			}
			setStatus((await res.json()) as SteamStatus);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void refreshStatus();
	}, [refreshStatus]);

	const syncSteam = useCallback(async (quiet: boolean) => {
		setSyncing(true);
		try {
			const res = await fetch(`${stillApiOrigin()}/api/games/steam/sync`, {
				method: "POST",
				credentials: "include",
				cache: "no-store",
			});
			if (!res.ok) {
				const message = (await res.text().catch(() => "")).trim();
				if (!quiet) toast.error(message || "Couldn't sync Steam. Try again.");
				return;
			}
			const body = (await res.json()) as {
				lastSyncedAt: string;
				lastSync: SteamSyncSummary;
				diaryCandidateCount?: number;
			};
			setStatus((prev) => ({
				connected: prev?.connected ?? true,
				lastSyncedAt: body.lastSyncedAt,
				lastSync: body.lastSync,
				diaryCandidateCount: body.diaryCandidateCount ?? 0,
			}));
			// The button itself says it synced; only news gets a toast.
			if (!quiet && body.lastSync.wishlistAdded > 0) {
				toast.success(
					`${plural(body.lastSync.wishlistAdded, "game", "games")} added to your Wishlist from Steam`,
				);
			}
		} catch {
			if (!quiet) toast.error("Couldn't sync Steam. Try again.");
		} finally {
			setSyncing(false);
		}
	}, []);

	/* First visit after connecting: bring the wishlist and library over once. */
	useEffect(() => {
		if (!status?.connected || status.lastSyncedAt || autoSyncedRef.current) {
			return;
		}
		autoSyncedRef.current = true;
		void syncSteam(true);
	}, [status, syncSteam]);

	const syncInfo = status?.lastSync ? steamSyncLines(status.lastSync) : null;

	const connected = status?.connected === true;
	const syncSummary = syncing
		? "Syncing your wishlist and library…"
		: status?.lastSyncedAt
			? `Connected. Last synced ${formatSyncedAt(status.lastSyncedAt)}.`
			: "Connected. Not synced yet.";
	const candidateCount = status?.diaryCandidateCount ?? 0;

	return (
		<>
			<SettingsRow
				title="Steam account"
				description={
					<span aria-live="polite">
						{loading
							? "Checking connection…"
							: connected
								? syncSummary
								: "Not connected. Connecting brings your Steam wishlist, library and playtime into Sense."}
					</span>
				}
				stacked
			>
				<button
					type="button"
					className={
						connected ? SETTINGS_PILL_CLASS : SETTINGS_PRIMARY_PILL_CLASS
					}
					disabled={connecting || loading}
					onClick={() => {
						setConnecting(true);
						window.location.href = `${stillApiOrigin()}/api/games/steam/connect`;
					}}
				>
					{connecting ? (
						<Loader4Glyph18 className="size-4 animate-spin" aria-hidden />
					) : null}
					{connected ? "Reconnect" : "Connect Steam"}
				</button>
				{connected ? (
					<SyncButton
						className={cn(SETTINGS_PILL_CLASS, "aria-disabled:opacity-100")}
						busy={syncing}
						syncedAt={status?.lastSyncedAt ?? null}
						label="Sync now"
						busyLabel="Syncing"
						doneLabel="Synced"
						disabled={loading}
						onClick={() => void syncSteam(false)}
					/>
				) : null}
			</SettingsRow>

			{connected && syncInfo && !syncing ? (
				<div className="mb-3 flex flex-col gap-2 rounded-2xl bg-card px-4 py-3.5 text-foreground/85 text-sm leading-relaxed">
					{syncInfo.lines.map((line) => (
						<p key={line} className="text-pretty">
							{line}
						</p>
					))}
					{syncInfo.privateNote ? (
						<p className="text-pretty text-muted-foreground">
							{syncInfo.privateNote}
						</p>
					) : null}
				</div>
			) : null}

			{connected && candidateCount > 0 && !syncing ? (
				<SettingsRow
					title="Played, not logged"
					description={`${plural(candidateCount, "game you played on Steam isn't", "games you played on Steam aren't")} in your diary yet.`}
				>
					<button
						type="button"
						className={SETTINGS_PILL_CLASS}
						onClick={() => setDiaryReviewOpen(true)}
					>
						Review
					</button>
				</SettingsRow>
			) : null}

			<SettingsSwitchRow
				title="Publish my Steam review when I log a game"
				description="Logging a game also brings over your Steam review for it, if you wrote one."
				checked={values.steamPublishReviewOnLog}
				onChange={(next) => setValue("steamPublishReviewOnLog", next)}
			/>

			<SteamDiaryReviewDialog
				open={diaryReviewOpen}
				onClose={() => setDiaryReviewOpen(false)}
				onDone={() =>
					setStatus((prev) =>
						prev ? { ...prev, diaryCandidateCount: 0 } : prev,
					)
				}
			/>
		</>
	);
}
