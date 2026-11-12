"use client";

import { Button } from "@still/ui/components/button";
import { useState } from "react";
import { toast } from "sonner";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import {
	type GameViewerLog,
	useGameQuickLog,
} from "@/components/games/game-quick-log-sheet";
import { AddToListControl } from "@/components/list/add-to-list-control";
import { authClient } from "@/lib/auth-client";
import { stillApiOrigin } from "@/lib/still-api-origin";

/** Hero actions on `/games/[id]` — Quick Log and wishlist (guest dialog when unsigned). */
export function GameDetailPrimaryActions({
	gameId,
	title,
	coverUrl,
	platforms,
	averageRating,
	viewerLog,
}: {
	gameId: number;
	title: string;
	coverUrl?: string | null;
	platforms: string[];
	averageRating?: number | null;
	viewerLog?: GameViewerLog | null;
}) {
	const { data: session } = authClient.useSession();
	const signedIn = Boolean(session?.user);
	const [busy, setBusy] = useState(false);
	const openGameQuickLog = useGameQuickLog((s) => s.open);

	function openQuickLog() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		openGameQuickLog({
			gameId,
			title,
			coverUrl,
			platforms,
			averageRating,
			existingLog: viewerLog ?? null,
		});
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
			<Button type="button" disabled={busy} onClick={openQuickLog}>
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
			<AddToListControl
				media={{ listingKind: "game", gameId }}
				disabled={busy}
			/>
		</div>
	);
}
