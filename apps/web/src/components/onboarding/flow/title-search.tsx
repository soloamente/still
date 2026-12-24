"use client";

import { XmarkGlyph18 } from "@still/ui/icons/nucleo-ui/XmarkGlyph18";
import { useEffect, useState } from "react";
import { OnboardingCover } from "@/components/onboarding/flow/onboarding-cover";
import { OnboardingFieldInput } from "@/components/onboarding/onboarding-form-controls";
import { errorCopy } from "@/lib/error-copy";
import { searchOnboardingTitles } from "@/lib/onboarding-actions";
import {
	type OnboardingKind,
	type OnboardingTitle,
	onboardingTitleKey,
} from "@/lib/onboarding-title";

const SEARCH_DELAY_MS = 250;
const MIN_QUERY = 2;

const KIND_LABEL: Record<OnboardingKind, string> = {
	movie: "Film",
	tv: "Show",
	game: "Game",
};

type SearchState =
	| { status: "idle" | "searching" }
	| { status: "failed"; message: string }
	| { status: "done"; titles: OnboardingTitle[] };

function useTitleSearch(query: string): SearchState {
	const [state, setState] = useState<SearchState>({ status: "idle" });
	useEffect(() => {
		const wanted = query.trim();
		if (wanted.length < MIN_QUERY) {
			setState({ status: "idle" });
			return;
		}
		const abort = new AbortController();
		// Keep the last results on screen while the next ones load.
		setState((current) =>
			current.status === "done" ? current : { status: "searching" },
		);
		const timer = setTimeout(async () => {
			try {
				const titles = await searchOnboardingTitles(wanted, abort.signal);
				if (!abort.signal.aborted) setState({ status: "done", titles });
			} catch (error) {
				if (abort.signal.aborted) return;
				setState({
					status: "failed",
					message: errorCopy(error, "Couldn't search. Try again."),
				});
			}
		}, SEARCH_DELAY_MS);
		return () => {
			clearTimeout(timer);
			abort.abort();
		};
	}, [query]);
	return state;
}

function searchMessage(state: SearchState): string {
	if (state.status === "searching") return "Searching…";
	if (state.status === "failed") return state.message;
	if (state.status === "done" && state.titles.length === 0) {
		return "Nothing found. Try another title.";
	}
	return "";
}

/** Any film, show or game, to put on top of the deck. */
export function OnboardingTitleSearch({
	onPick,
	onClose,
}: {
	onPick: (title: OnboardingTitle) => void;
	onClose: () => void;
}) {
	const [query, setQuery] = useState("");
	const state = useTitleSearch(query);

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: Escape anywhere inside closes the search.
		<div
			className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4"
			onKeyDown={(event) => {
				if (event.key === "Escape") onClose();
			}}
		>
			<div className="flex items-center gap-2">
				<div className="min-w-0 flex-1">
					<OnboardingFieldInput
						aria-label="Search films, shows and games"
						autoFocus
						className="bg-card"
						onChange={(event) => setQuery(event.target.value)}
						placeholder="Films, shows and games"
						value={query}
					/>
				</div>
				<button
					aria-label="Close search"
					className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-card text-foreground"
					onClick={onClose}
					type="button"
				>
					<XmarkGlyph18 aria-hidden className="size-4.5" />
				</button>
			</div>
			<p
				className="min-h-5 text-center text-muted-foreground text-sm empty:hidden"
				role="status"
			>
				{searchMessage(state)}
			</p>
			{state.status === "done" ? (
				<ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
					{state.titles.map((title) => (
						<li key={onboardingTitleKey(title)}>
							<button
								className="flex w-full cursor-pointer flex-col gap-2 rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-foreground focus-visible:outline-offset-4"
								onClick={() => onPick(title)}
								type="button"
							>
								<OnboardingCover className="w-full rounded-2xl" title={title} />
								<span className="px-1">
									<span className="line-clamp-2 font-medium text-foreground text-sm leading-tight">
										{title.title}
									</span>
									<span className="text-muted-foreground text-xs tabular-nums">
										{KIND_LABEL[title.kind]}
										{title.year ? `, ${title.year}` : ""}
									</span>
								</span>
							</button>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}
