"use client";

import { useAsyncOptions } from "@ui-sdk/react/async-options";
import { Button } from "@ui-sdk/react/button";
import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxItemText,
	ComboboxLabel,
	ComboboxList,
} from "@ui-sdk/react/combobox";
import { useRef, useState } from "react";

import { type CloseUpMedium, MEDIUM_LABEL } from "@/lib/close-up";
import {
	fetchGamesSearch,
	fetchMoviesSearch,
	fetchTvSearch,
} from "@/lib/still-api-fetch";

type Option = { id: string; label: string };

const MAX_OPTIONS = 8;

type TmdbRow = {
	id: number;
	title: string;
	release_date?: string;
	first_air_date?: string;
};
type GameRow = { igdbId: number; title: string };

async function searchTitles(
	medium: CloseUpMedium,
	query: string,
	signal: AbortSignal,
): Promise<Option[]> {
	if (medium === "game") {
		const { data, error } = await fetchGamesSearch(query, {
			signal,
			limit: MAX_OPTIONS,
		});
		if (error) throw new Error(`Search failed: ${error.status}`);
		const rows = (data as { results?: GameRow[] } | null)?.results ?? [];
		return rows.map((row) => ({ id: String(row.igdbId), label: row.title }));
	}
	const search = medium === "movie" ? fetchMoviesSearch : fetchTvSearch;
	const { data, error } = await search(query, { signal });
	if (error) throw new Error(`Search failed: ${error.status}`);
	const rows = (data as { results?: TmdbRow[] } | null)?.results ?? [];
	return rows.slice(0, MAX_OPTIONS).map((row) => {
		const year = (row.release_date ?? row.first_air_date ?? "").slice(0, 4);
		return {
			id: String(row.id),
			label: year ? `${row.title} (${year})` : row.title,
		};
	});
}

export function CloseUpGuessField({
	medium,
	busy,
	onGuess,
}: {
	medium: CloseUpMedium;
	busy: boolean;
	/** Null is a skip. Resolves true when the try was recorded. */
	onGuess: (titleId: number | null) => Promise<boolean>;
}) {
	const [choice, setChoice] = useState<Option | null>(null);
	const [query, setQuery] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const options = useAsyncOptions<Option>(
		(text, { signal }) => searchTitles(medium, text, signal),
		{ debounce: 250, minLength: 2 },
	);

	async function send(titleId: number | null) {
		const recorded = await onGuess(titleId);
		if (!recorded) return;
		setChoice(null);
		setQuery("");
		options.setQuery("");
		// On touch, focus would raise the keyboard over the wider picture.
		if (window.matchMedia("(hover: hover)").matches) inputRef.current?.focus();
	}

	return (
		<form
			className="flex flex-col gap-3"
			onSubmit={(event) => {
				event.preventDefault();
				if (choice && !busy) void send(Number(choice.id));
			}}
		>
			<Combobox<Option>
				value={choice}
				onValueChange={setChoice}
				query={query}
				onQueryChange={(text) => {
					setQuery(text);
					options.setQuery(text);
				}}
				filter={false}
				status={options.status}
				itemToLabel={(item) => item.label}
				itemToValue={(item) => item.id}
				isItemEqualToValue={(a, b) => a.id === b.id}
				autoHighlight
			>
				<ComboboxLabel className="font-medium text-sm">
					Which {MEDIUM_LABEL[medium].toLowerCase()} is this?
				</ComboboxLabel>
				<ComboboxInput
					ref={inputRef}
					placeholder="Search for a title"
					autoComplete="off"
					className="min-h-12 w-full rounded-full bg-background px-5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
				/>
				<ComboboxContent
					sideOffset={8}
					className="z-50 max-h-72 w-(--anchor-width) overflow-y-auto rounded-2xl bg-popover p-1.5"
				>
					<ComboboxList>
						{options.items.map((item) => (
							<ComboboxItem<Option>
								key={item.id}
								value={item}
								label={item.label}
								className="flex min-h-11 cursor-pointer items-center rounded-xl px-3.5 text-sm data-highlighted:bg-foreground/10"
							>
								<ComboboxItemText />
							</ComboboxItem>
						))}
					</ComboboxList>
					<ComboboxEmpty className="px-3.5 py-3 text-muted-foreground text-sm">
						{options.status === "error"
							? "Search isn't working. Try again."
							: options.status === "loading"
								? "Searching"
								: query.trim().length < 2
									? "Type at least two letters"
									: "No titles found"}
					</ComboboxEmpty>
				</ComboboxContent>
			</Combobox>
			<div className="flex items-center gap-2">
				<Button
					type="submit"
					disabled={busy || !choice}
					className="min-h-11 flex-1 rounded-full bg-foreground px-6 font-semibold text-background text-sm disabled:opacity-40"
				>
					Guess
				</Button>
				<Button
					type="button"
					disabled={busy}
					onClick={() => void send(null)}
					className="min-h-11 rounded-full bg-background px-6 font-medium text-sm disabled:opacity-40"
				>
					Skip
				</Button>
			</div>
		</form>
	);
}
