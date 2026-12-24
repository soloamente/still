"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { SteamDiaryReviewDialog } from "@/components/games/steam-diary-review-dialog";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import {
	fetchSteamAutoSync,
	markSteamDiaryCheckedToday,
	steamDiaryCheckedToday,
} from "@/lib/steam-diary-client";

/** Wait for first paint — this is background work. */
const STEAM_DIARY_CHECK_DELAY_MS = 2500;

/** Settings already shows the same question in place. */
function isSteamSettingsPath(pathname: string): boolean {
	return pathname.startsWith("/me/settings");
}

/**
 * Once a day on app open: quietly sync Steam (the server skips Steam when the
 * last sync is under a day old) and, when it found played games that aren't in
 * the diary yet, ask with a small card instead of a blocking dialog.
 */
export function SteamDiaryPrompt() {
	const pathname = usePathname() ?? "";
	const reduceMotion = useReducedMotion();
	const [count, setCount] = useState(0);
	const [cardOpen, setCardOpen] = useState(false);
	const [reviewOpen, setReviewOpen] = useState(false);

	useEffect(() => {
		if (steamDiaryCheckedToday()) return;
		let cancelled = false;
		const timer = window.setTimeout(() => {
			void fetchSteamAutoSync().then((result) => {
				if (cancelled || result == null) return;
				markSteamDiaryCheckedToday();
				if (result.connected && result.diaryCandidateCount > 0) {
					setCount(result.diaryCandidateCount);
					setCardOpen(true);
				}
			});
		}, STEAM_DIARY_CHECK_DELAY_MS);
		return () => {
			cancelled = true;
			window.clearTimeout(timer);
		};
	}, []);

	const showCard = cardOpen && !reviewOpen && !isSteamSettingsPath(pathname);
	const gamesLabel = `${count} ${count === 1 ? "game" : "games"}`;

	return (
		<>
			<AnimatePresence>
				{showCard ? (
					<motion.aside
						key="steam-diary-prompt"
						aria-label="Steam games to add to your diary"
						initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
						animate={{ opacity: 1, y: 0 }}
						exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
						transition={{ duration: reduceMotion ? 0 : 0.24, ease: "easeOut" }}
						className="fixed bottom-24 left-4 z-[60] w-[min(calc(100vw-2rem),22rem)] rounded-3xl bg-card p-5 text-foreground shadow-mobbin-xl md:bottom-6 md:left-6"
					>
						<Button
							type="button"
							variant="ghost"
							size="icon-pill"
							aria-label="Not now"
							className="absolute top-3 right-3 text-muted-foreground"
							onClick={() => setCardOpen(false)}
						>
							<X className="size-4" aria-hidden />
						</Button>
						<p className="pr-8 font-semibold text-base tracking-tight">
							You played {gamesLabel} on Steam
						</p>
						<p className="mt-1 text-pretty text-muted-foreground text-sm leading-relaxed">
							{count === 1 ? "It isn't" : "They aren't"} in your diary yet. Add{" "}
							{count === 1 ? "it" : "them"} with your hours?
						</p>
						<div className="mt-4 flex gap-2">
							<Button
								type="button"
								variant="default"
								size="pill"
								className="h-auto min-h-10 bg-foreground px-4 py-2 text-background hover:bg-foreground/90"
								onClick={() => setReviewOpen(true)}
							>
								Review
							</Button>
							<Button
								type="button"
								variant="ghost"
								size="pill"
								className={cn(
									"h-auto min-h-10 bg-background px-4 py-2",
									DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
								)}
								onClick={() => setCardOpen(false)}
							>
								Not now
							</Button>
						</div>
					</motion.aside>
				) : null}
			</AnimatePresence>
			<SteamDiaryReviewDialog
				open={reviewOpen}
				onClose={() => setReviewOpen(false)}
				onDone={() => setCardOpen(false)}
			/>
		</>
	);
}
