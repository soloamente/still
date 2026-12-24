"use client";

import { Popover, PopoverAnchoredContent } from "@still/ui/components/popover";
import { Textarea } from "@still/ui/components/textarea";
import { cn } from "@still/ui/lib/utils";
import { Loader2 } from "lucide-react";
import {
	type ChangeEvent,
	type ClipboardEvent,
	type FocusEvent,
	type KeyboardEvent,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { PastedLinkSuggestion } from "@/components/review/pasted-link-suggestion";
import {
	ListingMentionPickerRow,
	PatronMentionPickerRow,
	PersonMentionPickerRow,
} from "@/components/review/review-body-with-mentions";
import { SelectionTagToolbar } from "@/components/review/selection-tag-toolbar";
import { castCrewMetaLine } from "@/lib/cast-crew-search-query";
import {
	getActiveListingMentionQuery,
	getActivePeopleMentionQuery,
	insertListingMention,
	insertPatronMention,
	insertPersonMention,
	isPatronMentionQuery,
	listingMentionPickerSubtitle,
} from "@/lib/content-mentions";
import { findPastedCatalogueLink } from "@/lib/pasted-catalogue-link";
import {
	pastedLinkMatchSubtitle,
	pastedLinkMatchToken,
} from "@/lib/pasted-link-match";
import {
	measureSelectionViewportAnchor,
	measureTextareaCaretViewportAnchor,
	type TextareaCaretViewportAnchor,
} from "@/lib/textarea-caret-viewport";
import {
	fitsAfterReplace,
	pastedRange,
	replaceFieldRange,
	type TaggableSelection,
	taggableSelection,
} from "@/lib/textarea-edit";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";
import { useEscapeLayer } from "@/lib/use-escape-layer";
import { useListingMentionSearch } from "@/lib/use-listing-mention-search";
import { usePastedLinkSuggestion } from "@/lib/use-pasted-link-suggestion";
import { usePatronMentionSearch } from "@/lib/use-patron-mention-search";
import { usePeopleMentionSearch } from "@/lib/use-people-mention-search";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";
import { useTrackedAnchor } from "@/lib/use-tracked-anchor";

export const MENTION_TEXTAREA_DEFAULT_PLACEHOLDER =
	"Use # for films and @ for people";

/** Room a tag needs around its words: brackets, path and the longest handle. */
const TAG_MARKUP_LENGTH = 60;

const SELECTION_SETTLE_MS = 120;

type MentionPickerKind = "listing" | "people";

/** Top + bottom edge fades on mention picker lists — matches notifications inbox scrims. */
function MentionPickerMenuScrims({
	showHeaderFade,
	showFooterFade,
}: {
	showHeaderFade: boolean;
	showFooterFade: boolean;
}) {
	return (
		<>
			<div
				aria-hidden
				className={cn(
					"pointer-events-none absolute inset-x-0 top-0 z-10 h-12 bg-linear-to-b from-25% from-popover via-popover/85 to-transparent motion-reduce:transition-none",
					showHeaderFade ? "opacity-100" : "opacity-0",
				)}
			/>
			<div
				aria-hidden
				className={cn(
					"pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 bg-linear-to-t from-15% from-popover/95 via-popover/25 to-transparent motion-reduce:transition-none",
					showFooterFade ? "opacity-100" : "opacity-0",
				)}
			/>
		</>
	);
}

export type MentionTextareaListingContext = {
	kind: "movie" | "tv";
	tmdbId: number;
};

type MentionTextareaProps = {
	id: string;
	value: string;
	onChange: (next: string) => void;
	/** Title under review — title cast/crew rail for `@` when set. */
	listingContext?: MentionTextareaListingContext | null;
	className?: string;
	rows?: number;
	maxLength?: number;
	placeholder?: string;
};

/**
 * Review/comment body field: `#` film/TV and `@` people/patron autocomplete,
 * titles for pasted links, and tags for selected text.
 */
export function MentionTextarea({
	id,
	value,
	onChange,
	listingContext = null,
	className,
	rows = 6,
	maxLength,
	placeholder = MENTION_TEXTAREA_DEFAULT_PLACEHOLDER,
}: MentionTextareaProps) {
	const textareaRef = useRef<HTMLTextAreaElement>(null);
	const listScrollRef = useRef<HTMLDivElement>(null);
	const [pickerKind, setPickerKind] = useState<MentionPickerKind | null>(null);
	const [mentionRange, setMentionRange] = useState<{
		start: number;
		end: number;
	} | null>(null);
	const [mentionQuery, setMentionQuery] = useState("");
	const [highlightIndex, setHighlightIndex] = useState(0);
	const [caretAnchor, setCaretAnchor] =
		useState<TextareaCaretViewportAnchor | null>(null);

	const pickerOpen = pickerKind != null && mentionRange != null;

	const clipboardTextRef = useRef<string | null>(null);
	const pastedCaretRef = useRef<number | null>(null);
	const pasted = usePastedLinkSuggestion();
	const pastedMatch =
		!pickerOpen &&
		pasted.link &&
		pasted.match &&
		fitsAfterReplace(
			value,
			pasted.link,
			pastedLinkMatchToken(pasted.match),
			maxLength,
		)
			? pasted.match
			: null;

	const toolbarRef = useRef<HTMLDivElement>(null);
	const pastedPopupRef = useRef<HTMLDivElement>(null);
	const selectionTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
		undefined,
	);
	useEffect(() => () => clearTimeout(selectionTimerRef.current), []);
	const [selection, setSelection] = useState<TaggableSelection | null>(null);
	const [tagKind, setTagKind] = useState<"title" | "person" | null>(null);
	/** A selection someone waved away stays quiet until it changes. */
	const dismissedSelectionRef = useRef<string | null>(null);
	const [touchLayout, setTouchLayout] = useState(false);
	const hasRoomForTag =
		maxLength == null || value.length + TAG_MARKUP_LENGTH <= maxLength;
	const tagSelection =
		pickerOpen || pastedMatch || !hasRoomForTag ? null : selection;

	// Cast/crew search always runs; patrons are merged when the query looks handle-like.
	const includePatronSearch =
		pickerKind === "people" && isPatronMentionQuery(mentionQuery);

	const { results: listingResults, loading: listingLoading } =
		useListingMentionSearch(pickerKind === "listing" ? mentionQuery : "");
	const { results: peopleResults, loading: peopleLoading } =
		usePeopleMentionSearch({
			query: mentionQuery,
			listingContext,
			enabled: pickerKind === "people",
		});
	const { hits: patronResults, loading: patronLoading } =
		usePatronMentionSearch(mentionQuery, includePatronSearch);

	const resultCount = useMemo(() => {
		if (pickerKind === "listing") return listingResults.length;
		return peopleResults.length + patronResults.length;
	}, [
		listingResults.length,
		patronResults.length,
		peopleResults.length,
		pickerKind,
	]);

	const loading =
		pickerKind === "listing"
			? listingLoading
			: peopleLoading || (includePatronSearch && patronLoading);

	const listContentKey = useMemo(() => {
		if (pickerKind === "listing") {
			return listingResults
				.map((hit) => `${hit.listingKind}-${hit.id}`)
				.join("\0");
		}
		return [
			...peopleResults.map((hit) =>
				hit.source === "credit" ? `c-${hit.row.id}` : `s-${hit.row.id}`,
			),
			...patronResults.map((hit) => `p-${hit.userId}`),
		].join("\0");
	}, [listingResults, patronResults, peopleResults, pickerKind]);

	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		listScrollRef,
		pickerOpen && resultCount > 0,
		listContentKey,
	);

	const mentionHighlightKey = `${pickerKind}\0${mentionQuery}\0${resultCount}`;
	useEffect(() => {
		void mentionHighlightKey;
		setHighlightIndex(0);
	}, [mentionHighlightKey]);

	useEffect(() => {
		if (!pickerOpen || resultCount === 0) return;
		const row = listScrollRef.current?.querySelector(
			`[data-mention-index="${highlightIndex}"]`,
		);
		row?.scrollIntoView({ block: "nearest" });
	}, [highlightIndex, pickerOpen, resultCount]);

	const clearPicker = useCallback(() => {
		setPickerKind(null);
		setMentionRange(null);
		setMentionQuery("");
		setCaretAnchor(null);
	}, []);

	const syncMentionState = useCallback(
		(body: string, cursor: number) => {
			const listingActive = getActiveListingMentionQuery(body, cursor);
			if (listingActive) {
				setPickerKind("listing");
				setMentionRange({ start: listingActive.start, end: listingActive.end });
				setMentionQuery(listingActive.query);
				return;
			}

			const peopleActive = getActivePeopleMentionQuery(body, cursor);
			if (peopleActive) {
				setPickerKind("people");
				setMentionRange({ start: peopleActive.start, end: peopleActive.end });
				setMentionQuery(peopleActive.query);
				return;
			}

			clearPicker();
		},
		[clearPicker],
	);

	const syncCaretAnchor = useCallback(() => {
		const el = textareaRef.current;
		if (!el || mentionRange == null) {
			setCaretAnchor(null);
			return;
		}
		const cursor = el.selectionStart ?? mentionRange.end;
		setCaretAnchor(measureTextareaCaretViewportAnchor(el, cursor));
	}, [mentionRange]);

	const caretAnchorKey = `${value.length}\0${mentionQuery}\0${pickerKind}\0${mentionRange?.start ?? ""}:${mentionRange?.end ?? ""}`;
	useLayoutEffect(() => {
		void caretAnchorKey;
		syncCaretAnchor();
	}, [syncCaretAnchor, caretAnchorKey]);

	useEffect(() => {
		if (!pickerOpen) return;
		const el = textareaRef.current;
		if (!el) return;

		const handleReposition = () => syncCaretAnchor();
		el.addEventListener("scroll", handleReposition, { passive: true });
		window.addEventListener("resize", handleReposition);
		return () => {
			el.removeEventListener("scroll", handleReposition);
			window.removeEventListener("resize", handleReposition);
		};
	}, [pickerOpen, syncCaretAnchor]);

	const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
		const next = event.target.value;
		const caret = event.target.selectionStart ?? next.length;
		onChange(next);
		closeToolbar();
		syncMentionState(next, caret);

		const clipboardText = clipboardTextRef.current;
		clipboardTextRef.current = null;
		const range =
			clipboardText == null ? null : pastedRange(next, caret, clipboardText);
		const link = range
			? findPastedCatalogueLink(
					next.slice(range.start, range.end),
					window.location.host,
				)
			: null;
		if (range && link) {
			pastedCaretRef.current = caret;
			pasted.offer({
				start: range.start + link.start,
				end: range.start + link.end,
				target: link.target,
			});
		} else {
			// Typing on is how someone keeps the link.
			pasted.dismiss();
		}
	};

	/** Notes the text only: the browser does the pasting, instantly, as always. */
	const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
		clipboardTextRef.current = event.clipboardData.getData("text/plain");
	};

	const closeToolbar = () => {
		clearTimeout(selectionTimerRef.current);
		setSelection(null);
		setTagKind(null);
	};

	const acceptPastedMatch = () => {
		const el = textareaRef.current;
		if (!el || !pasted.link || !pastedMatch) return;
		replaceFieldRange(el, pasted.link, pastedLinkMatchToken(pastedMatch));
	};

	const tagSelectedText = (token: string) => {
		const el = textareaRef.current;
		if (!el || !selection) return;
		replaceFieldRange(el, selection, token);
	};

	const syncSelection = () => {
		const el = textareaRef.current;
		if (!el) return;
		// The offer belongs to the spot where the paste ended.
		if (
			pasted.link &&
			(el.selectionStart !== pastedCaretRef.current ||
				el.selectionEnd !== pastedCaretRef.current)
		) {
			pasted.dismiss();
		}
		const next = taggableSelection(
			el.value,
			el.selectionStart,
			el.selectionEnd,
		);
		clearTimeout(selectionTimerRef.current);
		if (!next) {
			dismissedSelectionRef.current = null;
			if (selection) closeToolbar();
			return;
		}
		const key = `${next.start}:${next.end}`;
		if (key === dismissedSelectionRef.current) return;
		dismissedSelectionRef.current = null;
		if (selection && key === `${selection.start}:${selection.end}`) return;
		// Waits for the selection to stop growing instead of chasing it.
		selectionTimerRef.current = setTimeout(() => {
			setTouchLayout(window.matchMedia("(pointer: coarse)").matches);
			setSelection(next);
			setTagKind(null);
		}, SELECTION_SETTLE_MS);
	};

	const dismissSelection = () => {
		dismissedSelectionRef.current = selection
			? `${selection.start}:${selection.end}`
			: null;
		closeToolbar();
	};

	const handleBlur = (event: FocusEvent<HTMLTextAreaElement>) => {
		const next = event.relatedTarget;
		if (next instanceof Node && toolbarRef.current?.contains(next)) return;
		pasted.dismiss();
		closeToolbar();
	};

	const focusText = () => textareaRef.current?.focus({ preventScroll: true });

	useEscapeLayer(
		pickerOpen || pastedMatch != null || tagSelection != null,
		() => {
			if (pickerOpen) return clearPicker();
			if (pastedMatch) return pasted.dismiss();
			focusText();
			if (tagKind) return setTagKind(null);
			dismissSelection();
		},
	);

	const pastedAnchor = useTrackedAnchor(
		pastedMatch && pasted.link
			? `${pasted.link.start}:${pasted.link.end}`
			: null,
		() => {
			const el = textareaRef.current;
			return el && pasted.link
				? measureSelectionViewportAnchor(el, pasted.link, { align: "start" })
				: null;
		},
		{ fieldRef: textareaRef, popupRef: pastedPopupRef, followsText: true },
	);
	const selectionAnchor = useTrackedAnchor(
		tagSelection
			? `${tagSelection.start}:${tagSelection.end}:${touchLayout}`
			: null,
		() => {
			const el = textareaRef.current;
			if (!el || !tagSelection) return null;
			return measureSelectionViewportAnchor(el, tagSelection, {
				wholeField: touchLayout,
			});
		},
		{
			fieldRef: textareaRef,
			popupRef: toolbarRef,
			followsText: !touchLayout,
		},
	);
	// Drawers trap focus and clicks, so popups that need either live inside.
	const popupContainer =
		textareaRef.current?.closest<HTMLElement>('[role="dialog"]') ?? null;

	const hint = pastedMatch
		? `${pastedMatch.label}, ${pastedLinkMatchSubtitle(pastedMatch)}. Press Tab to use the title, or keep typing to keep the link.`
		: tagSelection && !tagKind
			? "Press Tab to tag the selected text."
			: "";

	const handleSelect = (index: number) => {
		const range = mentionRange;
		const el = textareaRef.current;
		if (!range || !el || pickerKind == null) return;

		let nextBody = value;
		let nextCursor = range.end;

		if (pickerKind === "listing") {
			const hit = listingResults[index];
			if (!hit) return;
			({ nextBody, nextCursor } = insertListingMention(value, range, {
				title: hit.title,
				listingKind: hit.listingKind,
				tmdbId: hit.id,
			}));
		} else if (index < peopleResults.length) {
			const hit = peopleResults[index];
			if (!hit) return;
			const name = hit.source === "credit" ? hit.row.name : hit.row.name;
			const tmdbPersonId = hit.source === "credit" ? hit.row.id : hit.row.id;
			({ nextBody, nextCursor } = insertPersonMention(value, range, {
				name,
				tmdbPersonId,
			}));
		} else {
			const hit = patronResults[index - peopleResults.length];
			if (!hit) return;
			({ nextBody, nextCursor } = insertPatronMention(value, range, {
				displayName: hit.displayName,
				handle: hit.handle,
			}));
		}

		clearPicker();
		replaceFieldRange(el, range, nextBody.slice(range.start, nextCursor));
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (event.nativeEvent.isComposing) return;
		const plainTab =
			event.key === "Tab" &&
			!(event.shiftKey || event.altKey || event.ctrlKey || event.metaKey);
		if (plainTab && pastedMatch) {
			event.preventDefault();
			acceptPastedMatch();
			return;
		}
		if (plainTab && tagSelection) {
			const firstControl =
				toolbarRef.current?.querySelector<HTMLElement>("input, button");
			if (!firstControl) return;
			event.preventDefault();
			firstControl.focus({ preventScroll: true });
			return;
		}
		if (!pickerOpen || resultCount === 0) return;

		if (event.key === "ArrowDown") {
			event.preventDefault();
			setHighlightIndex((current) => (current + 1) % resultCount);
			return;
		}
		if (event.key === "ArrowUp") {
			event.preventDefault();
			setHighlightIndex((current) => (current - 1 + resultCount) % resultCount);
			return;
		}
		if (event.key === "Enter" || event.key === "Tab") {
			event.preventDefault();
			handleSelect(highlightIndex);
		}
	};

	const pickerAriaLabel =
		pickerKind === "listing"
			? "Tag a film or show"
			: "Tag cast, crew, or patrons";

	const emptyCopy = (() => {
		if (pickerKind === "listing") {
			return mentionQuery
				? `No matches for #${mentionQuery}`
				: "Type # and a film or TV title to tag it";
		}
		return mentionQuery
			? `No matches for @${mentionQuery.replace(/^@+/, "")}`
			: listingContext
				? "Type @ to tag cast, crew, or patrons"
				: "Type @ and a name to tag someone";
	})();

	return (
		<>
			<Popover open={pickerOpen} modal={false}>
				<Textarea
					ref={textareaRef}
					id={id}
					value={value}
					onChange={handleChange}
					onKeyDown={handleKeyDown}
					onPaste={handlePaste}
					onSelect={syncSelection}
					onBlur={handleBlur}
					onClick={(event) =>
						syncMentionState(
							value,
							event.currentTarget.selectionStart ?? value.length,
						)
					}
					onKeyUp={(event) => {
						// Letting go of Escape must not reopen what it just closed.
						if (event.key === "Escape") return;
						syncMentionState(
							value,
							event.currentTarget.selectionStart ?? value.length,
						);
					}}
					rows={rows}
					maxLength={maxLength}
					placeholder={placeholder}
					spellCheck
					className={className}
				/>

				<PopoverAnchoredContent
					anchor={caretAnchor}
					side="top"
					align="start"
					sideOffset={8}
					initialFocus={false}
					positionerClassName="z-[100]"
					className="w-[min(100vw-2rem,20rem)] overflow-visible rounded-[1.75rem] border-0 bg-popover p-2 text-popover-foreground shadow-mobbin-xl ring-1 ring-foreground/10"
					role="listbox"
					aria-label={pickerAriaLabel}
				>
					{loading ? (
						<div className="flex items-center justify-center gap-2 px-3 py-4 text-muted-foreground text-sm">
							<Loader2 className="size-4 animate-spin" aria-hidden />
							Searching…
						</div>
					) : resultCount === 0 ? (
						<p className="px-3 py-4 text-center text-muted-foreground text-sm">
							{emptyCopy}
						</p>
					) : (
						<div className="relative min-h-0 overflow-hidden rounded-2xl">
							<MentionPickerMenuScrims
								showHeaderFade={showHeaderFade}
								showFooterFade={showFooterFade}
							/>
							<div
								ref={listScrollRef}
								className="scrollbar-none max-h-56 min-h-0 overflow-y-auto overscroll-y-contain [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
							>
								{pickerKind === "listing"
									? listingResults.map((hit, index) => (
											<div
												key={`${hit.listingKind}-${hit.id}`}
												data-mention-index={index}
											>
												<ListingMentionPickerRow
													title={hit.title}
													subtitle={listingMentionPickerSubtitle(hit)}
													posterUrl={tmdbPosterUrlFromPath(
														hit.poster_url,
														"w92",
													)}
													active={index === highlightIndex}
													onMouseEnter={() => setHighlightIndex(index)}
													onSelect={() => handleSelect(index)}
												/>
											</div>
										))
									: null}
								{pickerKind === "people"
									? peopleResults.map((hit, index) => {
											const name = hit.row.name;
											const subtitle =
												hit.source === "credit"
													? hit.row.role
													: castCrewMetaLine(hit.row);
											const profileUrl =
												hit.source === "credit"
													? hit.row.profileUrl
													: hit.row.profileUrl;
											return (
												<div
													key={
														hit.source === "credit"
															? `credit-${hit.row.id}`
															: `search-${hit.row.id}`
													}
													data-mention-index={index}
												>
													<PersonMentionPickerRow
														name={name}
														subtitle={subtitle}
														profileUrl={profileUrl}
														active={index === highlightIndex}
														onMouseEnter={() => setHighlightIndex(index)}
														onSelect={() => handleSelect(index)}
													/>
												</div>
											);
										})
									: null}
								{pickerKind === "people" && includePatronSearch
									? patronResults.map((hit, patronIndex) => {
											const index = peopleResults.length + patronIndex;
											return (
												<div key={hit.userId} data-mention-index={index}>
													<PatronMentionPickerRow
														displayName={hit.displayName}
														handle={hit.handle}
														portraitUrl={hit.image}
														active={index === highlightIndex}
														onMouseEnter={() => setHighlightIndex(index)}
														onSelect={() => handleSelect(index)}
													/>
												</div>
											);
										})
									: null}
							</div>
						</div>
					)}
				</PopoverAnchoredContent>
			</Popover>
			<PastedLinkSuggestion
				match={pastedMatch}
				anchor={pastedAnchor}
				popupRef={pastedPopupRef}
				container={popupContainer}
				onAccept={acceptPastedMatch}
			/>
			<SelectionTagToolbar
				selection={tagSelection}
				anchor={selectionAnchor}
				side={touchLayout ? "bottom" : "top"}
				container={popupContainer}
				popupRef={toolbarRef}
				kind={tagKind}
				onKindChange={(next) => {
					if (!next) focusText();
					setTagKind(next);
				}}
				listingContext={listingContext}
				onTag={tagSelectedText}
				onLeave={({ returnFocus }) => {
					if (returnFocus) focusText();
					dismissSelection();
				}}
			/>
			<p className="sr-only" aria-live="polite">
				{hint}
			</p>
		</>
	);
}
