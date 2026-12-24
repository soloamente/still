"use client";

import { Input } from "@still/ui/components/input";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@still/ui/components/popover";
import { cn } from "@still/ui/lib/utils";
import { Loader2, Search } from "lucide-react";
import Image from "next/image";
import { type ReactElement, useEffect, useRef, useState } from "react";

import {
	fetchProfileGameLogs,
	type ProfileGameLogRow,
} from "@/lib/fetch-profile-games-client";
import { igdbPosterDisplayUrl } from "@/lib/igdb-image-url";
import { showcaseItemKey } from "@/lib/profile-showcase";

export type ShowcaseGamePick = ProfileGameLogRow["game"];

/** Upper bound on pages read (72 games per page in the API is ~3,600 games). */
const MAX_PICKER_PAGES = 50;

/** Every game the patron logged, A–Z — `null` when a page fails. */
async function loadAllLoggedGames(
	handle: string,
	signal: AbortSignal,
): Promise<ShowcaseGamePick[] | null> {
	const all: ShowcaseGamePick[] = [];
	for (let page = 1; page <= MAX_PICKER_PAGES; page += 1) {
		const res = await fetchProfileGameLogs(handle, {
			order: "title",
			status: "all",
			page,
			limit: 72,
			signal,
		});
		if ("error" in res) return null;
		all.push(...res.results.map((row) => row.game));
		if (page >= res.total_pages) break;
	}
	return all;
}

/** Case- and accent-insensitive title match. */
function foldTitle(value: string): string {
	return value
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase();
}

/**
 * Games spotlight picker — the patron's own logged games (a spotlight slot
 * must be in the diary), filtered as they type. Anchored to the **Add** slot.
 */
export function ProfileShowcaseGamePickerPopover({
	handle,
	trigger,
	disabled,
	reservedKeys,
	onPick,
}: {
	handle: string;
	trigger: ReactElement;
	disabled?: boolean;
	/** Already in the spotlight — rows stay visible but not selectable. */
	reservedKeys: ReadonlySet<string>;
	onPick: (game: ShowcaseGamePick) => void;
}) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [games, setGames] = useState<ShowcaseGamePick[] | null>(null);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		if (!open) {
			setQuery("");
			return;
		}
		const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
		// Reload on every open: a game logged since the last open must show up,
		// and every page is read so long diaries are searchable in full.
		setGames(null);
		setFailed(false);
		const controller = new AbortController();
		void loadAllLoggedGames(handle, controller.signal).then((all) => {
			if (controller.signal.aborted) return;
			if (all == null) {
				setFailed(true);
				return;
			}
			setGames(all);
		});
		return () => {
			window.clearTimeout(timer);
			controller.abort();
		};
	}, [open, handle]);

	const needle = foldTitle(query.trim());
	const visible = (games ?? []).filter((game) =>
		needle ? foldTitle(game.title).includes(needle) : true,
	);

	return (
		<Popover open={open} onOpenChange={setOpen} modal={false}>
			<PopoverTrigger render={trigger} disabled={disabled} />
			<PopoverContent
				side="bottom"
				align="center"
				sideOffset={10}
				initialFocus={false}
				positionerClassName="z-[250]"
				className="w-[min(100vw-2rem,20rem)] overflow-visible rounded-[1.75rem] border-0 bg-popover p-2 text-popover-foreground shadow-mobbin-xl ring-1 ring-foreground/10"
			>
				<div className="relative mb-2">
					<Search
						className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
						aria-hidden
					/>
					<Input
						ref={inputRef}
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						placeholder="Search your games…"
						autoComplete="off"
						spellCheck={false}
						className="h-10 rounded-2xl border-0 bg-background pl-10 text-sm"
					/>
				</div>

				{games == null && !failed ? (
					<div className="flex items-center justify-center gap-2 px-3 py-4 text-muted-foreground text-sm">
						<Loader2 className="size-4 animate-spin" aria-hidden />
						Loading your games…
					</div>
				) : failed ? (
					<p className="px-3 py-4 text-center text-muted-foreground text-sm">
						Couldn't load your games. Try again shortly.
					</p>
				) : visible.length === 0 ? (
					<p className="px-3 py-4 text-center text-muted-foreground text-sm">
						{needle
							? `No logged games match “${query.trim()}”`
							: "Log a game to add it to your spotlight"}
					</p>
				) : (
					<ul
						className="scrollbar-none flex max-h-56 flex-col gap-1 overflow-y-auto overscroll-y-contain"
						aria-label="Your games"
					>
						{visible.map((game) => {
							const taken = reservedKeys.has(
								showcaseItemKey({ kind: "game", id: game.igdbId }),
							);
							return (
								<li key={game.igdbId}>
									<button
										type="button"
										disabled={taken}
										onClick={() => {
											onPick(game);
											setOpen(false);
										}}
										className={cn(
											"flex w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left text-sm transition-colors",
											taken
												? "cursor-not-allowed opacity-50"
												: "[@media(hover:hover)]:hover:bg-background",
										)}
									>
										<span className="relative aspect-2/3 w-8 shrink-0 overflow-hidden rounded-md bg-muted/30">
											{game.coverUrl ? (
												<Image
													src={igdbPosterDisplayUrl(game.coverUrl)}
													alt=""
													fill
													sizes="32px"
													className="object-cover"
												/>
											) : null}
										</span>
										<span className="min-w-0 flex-1 truncate text-foreground">
											{game.title}
										</span>
										{taken ? (
											<span className="shrink-0 text-muted-foreground text-xs">
												Added
											</span>
										) : null}
									</button>
								</li>
							);
						})}
					</ul>
				)}
			</PopoverContent>
		</Popover>
	);
}
