"use client";

import { DotsGlyph18 } from "@still/ui/icons/nucleo-ui/DotsGlyph18";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
	type ComponentType,
	type FocusEvent,
	type KeyboardEvent,
	type Ref,
	useEffect,
	useId,
	useImperativeHandle,
	useRef,
	useState,
} from "react";

import { logRatingBlurSwap } from "@/lib/log-rating-motion";

/** Where an arrow key goes next in a list of `count` items, wrapping at the ends. */
function nextItemIndex(key: string, index: number, count: number): number {
	if (key === "ArrowDown") return (index + 1) % count;
	if (key === "ArrowUp") return (index - 1 + count) % count;
	if (key === "Home") return 0;
	if (key === "End") return count - 1;
	return -1;
}

export type SuggestionMenuItem = {
	label: string;
	Icon: ComponentType<{ "aria-hidden"?: boolean }>;
	onSelect: () => void;
};

/**
 * Round button beside the card's main button that turns into its own menu
 * (`.suggestion-more` in `suggestion-cards.css`). Built by hand because a menu
 * part from the UI SDK is always a second surface over the button.
 */
export function SuggestionMoreMenu({
	title,
	items,
	triggerRef,
	isRating = false,
	onSkip = null,
}: {
	title: string;
	items: readonly SuggestionMenuItem[];
	triggerRef?: Ref<HTMLButtonElement>;
	/** The film was logged: the button reads **Skip** and leaves the rating step. */
	isRating?: boolean;
	/** `null` while the step cannot be left yet. */
	onSkip?: (() => void) | null;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const [open, setOpen] = useState(false);
	const menuId = useId();
	const rootRef = useRef<HTMLDivElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	useImperativeHandle(triggerRef, () => buttonRef.current as HTMLButtonElement);

	useEffect(() => {
		if (!open) return;
		menuRef.current
			?.querySelector<HTMLElement>("[role=menuitem]")
			?.focus({ preventScroll: true });
		const onPointerDown = (event: PointerEvent) => {
			if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
		};
		document.addEventListener("pointerdown", onPointerDown, true);
		return () =>
			document.removeEventListener("pointerdown", onPointerDown, true);
	}, [open]);

	const closeToButton = () => {
		setOpen(false);
		buttonRef.current?.focus({ preventScroll: true });
	};

	const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			closeToButton();
			return;
		}
		const buttons = Array.from(
			event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]"),
		);
		const next = nextItemIndex(
			event.key,
			buttons.indexOf(event.target as HTMLElement),
			buttons.length,
		);
		if (next < 0) return;
		event.preventDefault();
		buttons[next]?.focus({ preventScroll: true });
	};

	const onBlur = (event: FocusEvent<HTMLDivElement>) => {
		// Tab, or the card scrolling away. A press elsewhere is handled above.
		if (
			event.relatedTarget &&
			!rootRef.current?.contains(event.relatedTarget)
		) {
			setOpen(false);
		}
	};

	return (
		<div
			ref={rootRef}
			data-open={open ? "" : undefined}
			className="suggestion-more"
		>
			<div className="suggestion-more-surface">
				<div
					ref={menuRef}
					id={menuId}
					role="menu"
					tabIndex={-1}
					aria-label={`More for ${title}`}
					inert={!open}
					onKeyDown={onMenuKeyDown}
					onBlur={onBlur}
				>
					{items.map(({ label, Icon, onSelect }) => (
						<button
							key={label}
							type="button"
							role="menuitem"
							tabIndex={-1}
							className="suggestion-more-item flex h-11 w-full cursor-pointer items-center gap-3 whitespace-nowrap rounded-full pr-5 pl-4 text-left font-medium text-pure-white text-sm outline-none focus-visible:bg-pure-white/14 [@media(hover:hover)]:hover:bg-pure-white/14"
							onClick={() => {
								closeToButton();
								onSelect();
							}}
						>
							<Icon aria-hidden />
							{label}
						</button>
					))}
				</div>
				<button
					ref={buttonRef}
					type="button"
					{...(isRating
						? { "aria-disabled": onSkip == null }
						: {
								"aria-label": `More for ${title}`,
								"aria-haspopup": "menu" as const,
								"aria-expanded": open,
								"aria-controls": menuId,
							})}
					tabIndex={open ? -1 : undefined}
					onClick={() => (isRating ? onSkip?.() : setOpen(true))}
					className="suggestion-more-trigger inline-flex cursor-pointer items-center justify-center rounded-full text-pure-white outline-none focus-visible:ring-2 focus-visible:ring-pure-white focus-visible:ring-inset"
				>
					<AnimatePresence initial={false} mode="popLayout">
						<motion.span
							key={isRating ? "skip" : "more"}
							className="inline-flex font-semibold text-sm"
							{...(reduceMotion ? {} : logRatingBlurSwap)}
							transition={{ duration: 0.22 }}
						>
							{isRating ? (
								"Skip"
							) : (
								<DotsGlyph18 aria-hidden className="size-5" />
							)}
						</motion.span>
					</AnimatePresence>
				</button>
			</div>
		</div>
	);
}
