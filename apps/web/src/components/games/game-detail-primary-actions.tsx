"use client";

import { Button } from "@still/ui/components/button";
import { useState } from "react";
import { toast } from "sonner";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { AddToListControl } from "@/components/list/add-to-list-control";
import { authClient } from "@/lib/auth-client";
import { stillApiOrigin } from "@/lib/still-api-origin";

/** Hero actions on `/games/[id]` — Quick Log and wishlist (guest dialog when unsigned). */
export function GameDetailPrimaryActions({ gameId }: { gameId: number }) {
	const { data: session } = authClient.useSession();
	const signedIn = Boolean(session?.user);
	const [busy, setBusy] = useState(false);

	async function postLog() {
		if (!signedIn) {
			openGuestAccountDialog();
			return;
		}
		setBusy(true);
		try {
			// Server defaults status/platform on insert; update paths omit fields to preserve stored values.
			const res = await fetch(`${stillApiOrigin()}/api/logs`, {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ gameId }),
			});
			if (!res.ok) throw new Error("log failed");
			const data = (await res.json()) as { note?: string | null };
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
			<AddToListControl
				media={{ listingKind: "game", gameId }}
				disabled={busy}
			/>
		</div>
	);
}
