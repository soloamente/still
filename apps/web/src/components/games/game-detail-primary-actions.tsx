"use client";

import { Button } from "@still/ui/components/button";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { authClient } from "@/lib/auth-client";
import { stillApiOrigin } from "@/lib/still-api-origin";

/** Hero actions on `/games/[id]` — Quick Log and wishlist (guest dialog when unsigned). */
export function GameDetailPrimaryActions({
	gameId,
	platforms,
	hasCurrentLog: hasCurrentLogProp = false,
}: {
	gameId: number;
	platforms: readonly string[];
	/** When true, Quick Log sends only `gameId` so the server keeps status, score, hours, and platform. */
	hasCurrentLog?: boolean;
}) {
	const { data: session } = authClient.useSession();
	const signedIn = Boolean(session?.user);
	const [busy, setBusy] = useState(false);
	const [hasCurrentLog, setHasCurrentLog] = useState(hasCurrentLogProp);

	useEffect(() => {
		setHasCurrentLog(hasCurrentLogProp);
	}, [hasCurrentLogProp]);

	// Hero Quick Log needs to know insert vs update: first log sends platform + status.
	useEffect(() => {
		if (!signedIn || hasCurrentLogProp) return;
		const ac = new AbortController();
		void fetch(`${stillApiOrigin()}/api/logs/me/diary?media=game&limit=200`, {
			credentials: "include",
			signal: ac.signal,
		})
			.then((res) => (res.ok ? res.json() : null))
			.then((data: { results?: { game?: { igdbId?: number } }[] } | null) => {
				if (!data?.results) return;
				const logged = data.results.some((row) => row.game?.igdbId === gameId);
				if (logged) setHasCurrentLog(true);
			})
			.catch(() => {
				/* guest or aborted */
			});
		return () => ac.abort();
	}, [signedIn, gameId, hasCurrentLogProp]);

	function buildQuickLogBody(): Record<string, unknown> {
		if (hasCurrentLog) {
			return { gameId };
		}
		const gamePlatform = platforms[0]?.trim();
		if (!gamePlatform) {
			return { gameId };
		}
		return { gameId, gameStatus: "playing", gamePlatform };
	}

	async function postLog() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		setBusy(true);
		try {
			const res = await fetch(`${stillApiOrigin()}/api/logs`, {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(buildQuickLogBody()),
			});
			if (!res.ok) throw new Error("log failed");
			const data = (await res.json()) as { note?: string | null };
			setHasCurrentLog(true);
			if (data.note) toast.message(data.note);
			else toast.success("Logged");
		} catch {
			toast.error("Could not log this game");
		} finally {
			setBusy(false);
		}
	}

	async function postWishlist() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		setBusy(true);
		try {
			const res = await fetch(`${stillApiOrigin()}/api/game-wishlist`, {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ gameId }),
			});
			if (!res.ok) throw new Error("wishlist failed");
			toast.success("Saved to wishlist");
		} catch {
			toast.error("Could not save to wishlist");
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
			<Button type="button" disabled={busy} onClick={postLog}>
				Quick Log
			</Button>
			<Button
				type="button"
				variant="secondary"
				disabled={busy}
				onClick={postWishlist}
			>
				Wishlist
			</Button>
		</div>
	);
}
