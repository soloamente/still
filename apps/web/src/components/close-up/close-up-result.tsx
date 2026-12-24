"use client";

import { Button } from "@ui-sdk/react/button";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { useGameQuickLog } from "@/components/games/game-quick-log-sheet";
import { useQuickLog } from "@/components/log/quick-log-sheet";
import { authClient } from "@/lib/auth-client";
import {
	type CloseUpAnswer,
	type CloseUpMedium,
	type CloseUpRound,
	resultLine,
	shareText,
} from "@/lib/close-up";
import { stillApiOrigin } from "@/lib/still-api-origin";
import { toast } from "@/lib/toast";

const SECONDARY =
	"inline-flex min-h-11 items-center justify-center rounded-full bg-background px-5 font-medium text-sm disabled:opacity-40";

async function saveForLater(
	medium: CloseUpMedium,
	id: number,
): Promise<boolean> {
	const path = medium === "game" ? "/api/game-wishlist" : "/api/watchlist";
	const body =
		medium === "game"
			? { gameId: id }
			: medium === "tv"
				? { tvId: id }
				: { movieId: id };
	try {
		const response = await fetch(new URL(path, stillApiOrigin()), {
			method: "POST",
			credentials: "include",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
		return response.ok;
	} catch {
		return false;
	}
}

export function CloseUpResult({
	round,
	answer,
	focusOnMount,
}: {
	round: CloseUpRound;
	answer: CloseUpAnswer;
	/** True when the round ended just now, not on a reload. */
	focusOnMount: boolean;
}) {
	const { data: session } = authClient.useSession();
	const openQuickLog = useQuickLog((s) => s.open);
	const openGameQuickLog = useGameQuickLog((s) => s.open);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const [saved, setSaved] = useState(false);
	const [saving, setSaving] = useState(false);
	const isGame = round.medium === "game";
	const listName = isGame ? "wishlist" : "watchlist";

	useEffect(() => {
		if (focusOnMount) headingRef.current?.focus();
	}, [focusOnMount]);

	async function save() {
		if (!session?.user) return openGuestAccountDialog();
		setSaving(true);
		const ok = await saveForLater(round.medium, answer.id);
		setSaving(false);
		if (ok) setSaved(true);
		else toast.error(`Couldn't add it to your ${listName}. Try again.`);
	}

	function log() {
		if (!session?.user) return openGuestAccountDialog();
		if (isGame) {
			openGameQuickLog({
				gameId: answer.id,
				title: answer.title,
				platforms: answer.platforms,
			});
			return;
		}
		openQuickLog({
			...(round.medium === "tv" ? { tvId: answer.id } : { movieId: answer.id }),
			movieTitle: answer.title,
		});
	}

	async function share() {
		const text = shareText({
			number: round.number,
			status: round.status,
			entries: round.entries,
			url: `${window.location.origin}/close-up`,
		});
		try {
			await navigator.clipboard.writeText(text);
			toast.success("Result copied");
		} catch {
			toast.error("Couldn't copy your result.");
		}
	}

	return (
		<section className="flex flex-col gap-4">
			<h2
				ref={headingRef}
				tabIndex={-1}
				className="text-balance font-semibold text-2xl outline-none"
			>
				<span className="block font-normal text-base text-muted-foreground">
					{resultLine(round.status, round.entries.length)}
				</span>
				{answer.title}
				{answer.year ? ` (${answer.year})` : null}
			</h2>
			<div className="flex flex-wrap gap-2">
				<Button
					onClick={share}
					className="min-h-11 rounded-full bg-foreground px-6 font-semibold text-background text-sm"
				>
					Copy result
				</Button>
				<Button onClick={save} disabled={saved || saving} className={SECONDARY}>
					{saved ? `On your ${listName}` : `Add to ${listName}`}
				</Button>
				<Button onClick={log} className={SECONDARY}>
					Log it
				</Button>
				<Link href={answer.href} className={SECONDARY}>
					Open title page
				</Link>
			</div>
			<p className="text-muted-foreground text-xs">
				{isGame
					? "Image from IGDB.com."
					: "Image from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB."}
			</p>
		</section>
	);
}
