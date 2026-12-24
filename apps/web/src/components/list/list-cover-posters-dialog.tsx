"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import { Loader2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { ModalSheetScrollScrims } from "@/components/ui/modal-sheet-scroll-scrims";
import { api } from "@/lib/api";
import { APP_MODAL_OVERLAY_CLASS } from "@/lib/app-modal-layer";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import {
	tmdbCorsSrc,
	tmdbCrossOrigin,
	tmdbPosterUrlFromPath,
} from "@/lib/tmdb-poster-url";
import { toast } from "@/lib/toast";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";

type CoverCandidate = { id: string; title: string; posterUrl: string | null };

type CandidatesState =
	| { status: "loading" }
	| { status: "error" }
	| { status: "ready"; items: CoverCandidate[]; maxPicks: number };

const DEFAULT_MAX_PICKS = 4;

/** Toggle `id` in the ordered pick list, never past `max`. */
function togglePick(picks: string[], id: string, max: number): string[] {
	if (picks.includes(id)) return picks.filter((pick) => pick !== id);
	if (picks.length >= max) return picks;
	return [...picks, id];
}

/**
 * Choose which list titles show on the list card's poster rail (up to 4, in tap
 * order). Saving clears an uploaded cover so the picks show; **Use recent** resets
 * to the most recently added titles.
 */
export function ListCoverPostersDialog({
	open,
	onOpenChange,
	listId,
	onSaved,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	listId: string;
	/** Poster URLs of the picks in order (empty = back to recent items). */
	onSaved?: (posterUrls: string[]) => void;
}) {
	const [mounted, setMounted] = useState(false);
	const [state, setState] = useState<CandidatesState>({ status: "loading" });
	const [picks, setPicks] = useState<string[]>([]);
	const [saving, setSaving] = useState(false);
	const scrollRef = useRef<HTMLDivElement>(null);
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		scrollRef,
		open,
		state.status,
	);

	useEffect(() => setMounted(true), []);

	useEffect(() => {
		if (!open) return;
		let cancelled = false;
		setState({ status: "loading" });
		void (async () => {
			try {
				const res = await api.api
					.lists({ id: listId })
					["cover-candidates"].get();
				if (cancelled) return;
				const data = res.data as {
					coverItemIds?: string[];
					maxPicks?: number;
					items?: { id: string; title: string; posterPath: string | null }[];
				} | null;
				if (res.error || !data?.items) {
					setState({ status: "error" });
					return;
				}
				const items = data.items.map((item) => ({
					id: item.id,
					title: item.title,
					posterUrl: tmdbPosterUrlFromPath(item.posterPath, "w185"),
				}));
				const known = new Set(items.map((item) => item.id));
				setPicks((data.coverItemIds ?? []).filter((id) => known.has(id)));
				setState({
					status: "ready",
					items,
					maxPicks: data.maxPicks ?? DEFAULT_MAX_PICKS,
				});
			} catch {
				if (!cancelled) setState({ status: "error" });
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [open, listId]);

	useEffect(() => {
		if (!open) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") onOpenChange(false);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open, onOpenChange]);

	async function save(nextPicks: string[]) {
		if (saving) return;
		setSaving(true);
		try {
			const res = await api.api
				.lists({ id: listId })
				.patch({ coverItemIds: nextPicks });
			if (res.error) {
				toast.error("Couldn't update the list posters");
				return;
			}
			const byId = new Map(
				state.status === "ready"
					? state.items.map((item) => [item.id, item.posterUrl])
					: [],
			);
			onSaved?.(
				nextPicks
					.map((id) => byId.get(id))
					.filter((url): url is string => Boolean(url)),
			);
			toast.success(
				nextPicks.length > 0 ? "List posters updated" : "Showing recent titles",
			);
			onOpenChange(false);
		} catch {
			toast.error("Couldn't update the list posters");
		} finally {
			setSaving(false);
		}
	}

	if (!mounted) return null;

	const maxPicks =
		state.status === "ready" ? state.maxPicks : DEFAULT_MAX_PICKS;

	return createPortal(
		<AnimatePresence>
			{open ? (
				<motion.div
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={{ duration: 0.18 }}
					className={APP_MODAL_OVERLAY_CLASS}
					onClick={() => onOpenChange(false)}
				>
					<motion.div
						role="dialog"
						aria-modal="true"
						aria-labelledby="list-cover-posters-title"
						initial={{ y: 32, opacity: 0, scale: 0.98 }}
						animate={{ y: 0, opacity: 1, scale: 1 }}
						exit={{ y: 16, opacity: 0, scale: 0.98 }}
						transition={{ duration: 0.18, ease: [0.165, 0.84, 0.44, 1] }}
						onClick={(event) => event.stopPropagation()}
						className="relative flex max-h-[min(92svh,760px)] w-full max-w-2xl flex-col overflow-hidden rounded-t-[2rem] bg-card px-6 pt-6 pb-0 md:rounded-[2rem] md:px-8 md:pt-8"
					>
						<div className="mb-2 flex justify-end">
							<Button
								type="button"
								variant="ghost"
								size="icon-pill"
								onClick={() => onOpenChange(false)}
								aria-label="Close"
								className="text-muted-foreground"
							>
								<X className="size-4" aria-hidden />
							</Button>
						</div>
						<h2
							id="list-cover-posters-title"
							className="text-balance text-center font-semibold text-foreground text-xl sm:text-2xl"
						>
							Choose posters
						</h2>
						<p className="mt-2 mb-5 text-balance text-center text-muted-foreground text-sm">
							Pick up to {maxPicks} titles for your list card, in the order you
							tap them.
						</p>

						<div className="relative min-h-0 flex-1">
							<div
								ref={scrollRef}
								className="max-h-[min(calc(92svh-14rem),520px)] overflow-y-auto overscroll-contain pb-24 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
							>
								{state.status === "loading" ? (
									<div className="grid h-40 place-items-center text-muted-foreground">
										<Loader2 className="size-5 animate-spin" aria-hidden />
										<span className="sr-only">Loading titles</span>
									</div>
								) : state.status === "error" ? (
									<p className="py-10 text-center text-muted-foreground text-sm">
										Couldn't load this list's titles.
									</p>
								) : state.items.length === 0 ? (
									<p className="py-10 text-center text-muted-foreground text-sm">
										Add titles to this list first.
									</p>
								) : (
									<ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
										{state.items.map((item) => {
											const order = picks.indexOf(item.id);
											const selected = order >= 0;
											const full = picks.length >= maxPicks;
											return (
												<li key={item.id}>
													<button
														type="button"
														aria-pressed={selected}
														aria-label={
															selected
																? `${item.title}, poster ${order + 1}`
																: item.title
														}
														disabled={!selected && full}
														onClick={() =>
															setPicks((prev) =>
																togglePick(prev, item.id, maxPicks),
															)
														}
														className={cn(
															"group relative block aspect-2/3 w-full overflow-hidden rounded-2xl bg-background transition-[opacity,transform] duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed motion-reduce:transition-none",
															!selected && full && "opacity-40",
															!selected &&
																!full &&
																"opacity-80 hover:opacity-100",
														)}
													>
														{item.posterUrl ? (
															<Image
																src={tmdbCorsSrc(item.posterUrl)}
																crossOrigin={tmdbCrossOrigin(item.posterUrl)}
																alt=""
																fill
																sizes="120px"
																unoptimized
																className="object-cover"
															/>
														) : (
															<span className="absolute inset-0 grid place-items-center p-2 text-center text-muted-foreground text-xs">
																{item.title}
															</span>
														)}
														{selected ? (
															<span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-foreground font-semibold text-background text-sm tabular-nums">
																{order + 1}
															</span>
														) : null}
													</button>
												</li>
											);
										})}
									</ul>
								)}
							</div>
							<ModalSheetScrollScrims
								showHeaderFade={showHeaderFade}
								showFooterFade={showFooterFade}
							/>
						</div>

						<footer className="absolute inset-x-3 bottom-3 z-20 flex items-center justify-between gap-3 md:inset-x-4 md:bottom-4">
							<Button
								type="button"
								variant="ghost"
								size="pill"
								disabled={saving || state.status !== "ready"}
								className={cn(
									"min-h-10 bg-background text-muted-foreground",
									DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
								)}
								onClick={() => void save([])}
							>
								Use recent
							</Button>
							<Button
								type="button"
								size="pill"
								disabled={saving || state.status !== "ready"}
								className="min-h-10 min-w-[8.5rem] bg-foreground px-5 text-background [@media(hover:hover)]:hover:bg-foreground/90"
								onClick={() => void save(picks)}
							>
								{saving ? (
									<Loader2 className="size-3.5 animate-spin" aria-hidden />
								) : (
									"Save posters"
								)}
							</Button>
						</footer>
					</motion.div>
				</motion.div>
			) : null}
		</AnimatePresence>,
		document.body,
	);
}
