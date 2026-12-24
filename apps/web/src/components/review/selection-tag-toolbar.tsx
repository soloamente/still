"use client";

import { Popover, PopoverAnchoredContent } from "@still/ui/components/popover";
import { ChevronLeftGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronLeftGlyph18";
import { ClapperboardGlyph18 } from "@still/ui/icons/nucleo-ui/ClapperboardGlyph18";
import { UserGlyph18 } from "@still/ui/icons/nucleo-ui/UserGlyph18";
import { cn } from "@still/ui/lib/utils";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import {
	type FocusEvent,
	type KeyboardEvent,
	type RefObject,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";

import {
	ListingMentionPickerRow,
	PatronMentionPickerRow,
	PersonMentionPickerRow,
} from "@/components/review/review-body-with-mentions";
import { castCrewMetaLine } from "@/lib/cast-crew-search-query";
import { COMPOSER_POPUP_SURFACE_CLASS } from "@/lib/composer-popup-surface";
import {
	formatListingMention,
	formatPatronMention,
	formatPersonMention,
	isPatronMentionQuery,
	listingMentionPickerSubtitle,
} from "@/lib/content-mentions";
import type { TextareaCaretViewportAnchor } from "@/lib/textarea-caret-viewport";
import type { TaggableSelection } from "@/lib/textarea-edit";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";
import { useListingMentionSearch } from "@/lib/use-listing-mention-search";
import { usePatronMentionSearch } from "@/lib/use-patron-mention-search";
import { usePeopleMentionSearch } from "@/lib/use-people-mention-search";

type TagKind = "title" | "person";

const TAG_ACTIONS = [
	{ kind: "title", label: "Tag a title", Icon: ClapperboardGlyph18 },
	{ kind: "person", label: "Tag a person", Icon: UserGlyph18 },
] as const;

const FIELD_COPY = {
	title: "Search films and shows",
	person: "Search people",
} as const;

/** Rows for one search, each carrying the tag it would write. */
function useTagHits(
	kind: TagKind,
	query: string,
	text: string,
	listingContext: { kind: "movie" | "tv"; tmdbId: number } | null,
) {
	const searchesPeople = kind === "person";
	const listings = useListingMentionSearch(searchesPeople ? "" : query);
	const people = usePeopleMentionSearch({
		query,
		listingContext,
		enabled: searchesPeople,
	});
	const patrons = usePatronMentionSearch(
		query,
		searchesPeople && isPatronMentionQuery(query),
	);

	if (!searchesPeople) {
		return {
			loading: listings.loading,
			hits: listings.results.map((hit) => ({
				type: "listing" as const,
				key: `${hit.listingKind}-${hit.id}`,
				hit,
				token: formatListingMention({
					title: text,
					listingKind: hit.listingKind,
					tmdbId: hit.id,
				}),
			})),
		};
	}
	return {
		loading: people.loading || patrons.loading,
		hits: [
			...people.results.map((hit) => ({
				type: "person" as const,
				key: `person-${hit.row.id}`,
				hit,
				token: formatPersonMention({ name: text, tmdbPersonId: hit.row.id }),
			})),
			...patrons.hits.map((hit) => ({
				type: "patron" as const,
				key: `patron-${hit.userId}`,
				hit,
				token: formatPatronMention({ displayName: text, handle: hit.handle }),
			})),
		],
	};
}

function TagSearchField({
	kind,
	text,
	listingContext,
	onBack,
	onTag,
}: {
	kind: TagKind;
	text: string;
	listingContext: { kind: "movie" | "tv"; tmdbId: number } | null;
	onBack: () => void;
	onTag: (token: string) => void;
}) {
	const listboxId = useId();
	const inputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const [query, setQuery] = useState(text);
	const [highlight, setHighlight] = useState(0);
	const { hits, loading } = useTagHits(kind, query, text, listingContext);
	const active = Math.min(highlight, hits.length - 1);
	const optionId = (index: number) => `${listboxId}-${index}`;

	useEffect(() => {
		// The selected words are the first search; typing replaces them.
		inputRef.current?.focus({ preventScroll: true });
		inputRef.current?.select();
	}, []);

	useEffect(() => {
		listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
	}, [active]);

	const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			if (hits.length === 0) return;
			const step = event.key === "ArrowDown" ? 1 : -1;
			setHighlight((active + step + hits.length) % hits.length);
			return;
		}
		if (event.key === "Enter") {
			event.preventDefault();
			const hit = hits[active];
			if (hit) onTag(hit.token);
		}
	};

	const showsList = hits.length > 0;
	const message = loading
		? "Searching…"
		: query.trim() && !showsList
			? "No matches. Try another name."
			: null;

	return (
		<div className="w-[min(100vw-2rem,20rem)]">
			<div className="flex items-center gap-1">
				<button
					type="button"
					aria-label="Back to tag options"
					className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground outline-none transition-colors focus-visible:bg-foreground/10 focus-visible:text-foreground [@media(hover:hover)]:hover:text-foreground"
					onClick={onBack}
				>
					<ChevronLeftGlyph18 aria-hidden />
				</button>
				<input
					ref={inputRef}
					type="text"
					role="combobox"
					value={query}
					placeholder={FIELD_COPY[kind]}
					aria-label={`${FIELD_COPY[kind]} to tag "${text}"`}
					aria-autocomplete="list"
					aria-expanded={showsList}
					aria-controls={showsList ? listboxId : undefined}
					aria-activedescendant={showsList ? optionId(active) : undefined}
					autoComplete="off"
					spellCheck={false}
					className="h-10 min-w-0 flex-1 bg-transparent pr-3 text-base outline-none placeholder:text-muted-foreground sm:text-sm"
					onChange={(event) => {
						setQuery(event.target.value);
						setHighlight(0);
					}}
					onKeyDown={handleKeyDown}
				/>
			</div>
			<p role="status" className={cn(!message && "sr-only")}>
				{message ? (
					<span className="block px-3 py-3 text-muted-foreground text-sm">
						{message}
					</span>
				) : null}
			</p>
			{showsList && !loading ? (
				<div
					ref={listRef}
					id={listboxId}
					role="listbox"
					aria-label={kind === "title" ? "Films and shows" : "People"}
					className="scrollbar-none max-h-56 overflow-y-auto overscroll-y-contain rounded-2xl"
					data-lenis-prevent
				>
					{hits.map((row, index) => {
						const shared = {
							id: optionId(index),
							active: index === active,
							onMouseEnter: () => setHighlight(index),
							onSelect: () => onTag(row.token),
						};
						switch (row.type) {
							case "listing":
								return (
									<ListingMentionPickerRow
										key={row.key}
										{...shared}
										title={row.hit.title}
										subtitle={listingMentionPickerSubtitle(row.hit)}
										posterUrl={tmdbPosterUrlFromPath(row.hit.poster_url, "w92")}
									/>
								);
							case "person":
								return (
									<PersonMentionPickerRow
										key={row.key}
										{...shared}
										name={row.hit.row.name}
										subtitle={
											row.hit.source === "credit"
												? row.hit.row.role
												: castCrewMetaLine(row.hit.row)
										}
										profileUrl={row.hit.row.profileUrl}
									/>
								);
							default:
								return (
									<PatronMentionPickerRow
										key={row.key}
										{...shared}
										displayName={row.hit.displayName}
										handle={row.hit.handle}
										portraitUrl={row.hit.image}
									/>
								);
						}
					})}
				</div>
			) : null}
		</div>
	);
}

/**
 * Appears by selected text in a review: the words stay, and gain a link to a
 * film, show or person. It never takes focus until someone asks for it.
 */
export function SelectionTagToolbar({
	selection,
	anchor,
	side,
	container,
	popupRef,
	kind,
	onKindChange,
	listingContext,
	onTag,
	onLeave,
}: {
	selection: TaggableSelection | null;
	anchor: TextareaCaretViewportAnchor | null;
	/** Phones put their own copy and paste menu above the selection. */
	side: "top" | "bottom";
	container: HTMLElement | null;
	popupRef: RefObject<HTMLDivElement | null>;
	/** Which search is open; `null` shows the two buttons. */
	kind: TagKind | null;
	onKindChange: (kind: TagKind | null) => void;
	listingContext: { kind: "movie" | "tv"; tmdbId: number } | null;
	onTag: (token: string) => void;
	/** Tab or focus left the toolbar. */
	onLeave: (options: { returnFocus: boolean }) => void;
}) {
	const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
		const next = event.relatedTarget;
		if (next instanceof Node && event.currentTarget.contains(next)) return;
		// Going back to the review keeps its selection, so the toolbar stays.
		if (next instanceof HTMLTextAreaElement) return;
		onLeave({ returnFocus: false });
	};

	return (
		<Popover open={selection != null} modal={false}>
			<PopoverAnchoredContent
				ref={popupRef}
				anchor={selection ? anchor : null}
				side={side}
				align="center"
				portalContainer={container}
				positionerClassName="z-[100]"
				className={cn(
					COMPOSER_POPUP_SURFACE_CLASS,
					"p-1",
					kind ? "rounded-[1.5rem]" : "rounded-full",
				)}
				role="group"
				aria-label="Tag selected text"
				onMouseDown={(event) => {
					// Pressing the toolbar must not drop the selection in the review.
					if (!(event.target instanceof HTMLInputElement)) {
						event.preventDefault();
					}
				}}
				onKeyDown={(event) => {
					if (event.key !== "Tab") return;
					event.preventDefault();
					onLeave({ returnFocus: true });
				}}
				onBlur={handleBlur}
			>
				{selection && kind ? (
					<TagSearchField
						key={kind}
						kind={kind}
						text={selection.text}
						listingContext={listingContext}
						onBack={() => onKindChange(null)}
						onTag={onTag}
					/>
				) : (
					<Toolbar
						aria-label="Tag selected text"
						className="flex items-center gap-1"
					>
						{TAG_ACTIONS.map(({ kind: next, label, Icon }) => (
							<ToolbarButton
								key={next}
								type="button"
								className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-3.5 font-medium text-foreground text-sm outline-none transition-colors duration-150 focus-visible:bg-foreground/10 active:bg-foreground/10 motion-reduce:transition-none [@media(hover:hover)]:hover:bg-foreground/10"
								onClick={() => onKindChange(next)}
							>
								<Icon aria-hidden className="size-4" />
								{label}
							</ToolbarButton>
						))}
					</Toolbar>
				)}
			</PopoverAnchoredContent>
		</Popover>
	);
}
