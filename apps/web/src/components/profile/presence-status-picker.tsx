"use client";

import type { PresenceDotState, PresenceStatus } from "@still/realtime";
import { cn } from "@still/ui/lib/utils";
import {
	Menu,
	MenuContent,
	MenuRadioGroup,
	MenuRadioItem,
	MenuTrigger,
} from "@ui-sdk/react/menu";
import { type FocusEvent, type KeyboardEvent, useRef, useState } from "react";

import {
	DOT_POSITION_CLASS,
	DOT_SIZE_CLASS,
	type PatronOnlineDotSize,
	PresenceDotCutout,
	presenceDotSurfaceClass,
} from "@/components/profile/patron-online-dot";
import { ownPresenceStore, useOwnPresence } from "@/lib/own-presence";

const STATUS_OPTIONS: ReadonlyArray<{
	status: PresenceStatus;
	label: string;
	dot: PresenceDotState;
}> = [
	{ status: "online", label: "Online", dot: "active" },
	{ status: "away", label: "Away", dot: "away" },
	{ status: "dnd", label: "Do not disturb", dot: "dnd" },
	{ status: "offline", label: "Appear offline", dot: "offline" },
];

const DOT_LABEL: Record<PresenceDotState, string> = {
	active: "Online",
	away: "Away",
	dnd: "Do not disturb",
	offline: "Appear offline",
};

/** Lines the row up with the portrait's left edge instead of the dot's. */
const START_ALIGN_OFFSET = -32;

/** The options sit in a row, but menus only move on Up and Down. */
const ROW_KEYS: Record<string, string> = {
	ArrowLeft: "ArrowUp",
	ArrowRight: "ArrowDown",
};

function moveAlongRow(event: KeyboardEvent<HTMLElement>) {
	const key = ROW_KEYS[event.key];
	if (!key) return;
	event.preventDefault();
	event.target.dispatchEvent(
		new globalThis.KeyboardEvent("keydown", {
			key,
			bubbles: true,
			cancelable: true,
		}),
	);
}

/**
 * Your own presence dot as a button. It opens a row of four statuses, previews the
 * one you point at on the dot, and closes once you pick.
 */
export function PresenceStatusPicker({
	size,
	align,
	className,
}: {
	size: PatronOnlineDotSize;
	/** `start` keeps the row inside a menu or sheet with the portrait on its left. */
	align: "start" | "center";
	className?: string;
}) {
	const { status, state } = useOwnPresence();
	const [preview, setPreview] = useState<PresenceDotState | null>(null);
	const shown = preview ?? state;
	const openedByKeyboardRef = useRef(false);

	/** The menu focuses its first item on a keyboard open; start on the current one. */
	function handleItemFocus(
		event: FocusEvent<HTMLElement>,
		dot: PresenceDotState,
	) {
		if (openedByKeyboardRef.current) {
			openedByKeyboardRef.current = false;
			const current =
				event.currentTarget.parentElement?.querySelector<HTMLElement>(
					"[data-checked]",
				);
			if (current && current !== event.currentTarget) {
				requestAnimationFrame(() => current.focus());
				return;
			}
		}
		setPreview(dot);
	}

	return (
		// The account menu around this dot has its own arrow keys and type-to-find.
		// biome-ignore lint/a11y/noStaticElementInteractions: only keeps keys inside the picker.
		<span
			className={cn("absolute z-30 flex", DOT_POSITION_CLASS[size], className)}
			data-vaul-no-drag=""
			onKeyDown={(event) => event.stopPropagation()}
		>
			<Menu
				modal={false}
				onOpenChange={(open) => {
					if (!open) setPreview(null);
				}}
			>
				<MenuTrigger
					type="button"
					onKeyDown={() => {
						openedByKeyboardRef.current = true;
					}}
					onPointerDown={() => {
						openedByKeyboardRef.current = false;
					}}
					aria-label={`Status: ${DOT_LABEL[state]}. Change status`}
					className={cn(
						"relative cursor-pointer outline-none transition-[scale] duration-200 ease-out",
						// The dot is tiny, so the button reaches past it.
						"after:absolute after:-inset-3.5 after:rounded-full",
						"focus-visible:outline-2 focus-visible:outline-foreground focus-visible:outline-offset-3",
						"motion-safe:data-open:scale-120 motion-safe:[@media(hover:hover)]:hover:scale-120",
						"motion-reduce:transition-none",
						presenceDotSurfaceClass(shown),
						DOT_SIZE_CLASS[size],
					)}
				>
					<PresenceDotCutout state={shown} morphs />
				</MenuTrigger>
				<MenuContent
					aria-label="Your status"
					align={align}
					alignOffset={align === "start" ? START_ALIGN_OFFSET : 0}
					side="bottom"
					sideOffset={14}
					collisionPadding={12}
					onKeyDown={moveAlongRow}
					className="z-[250] origin-(--transform-origin) rounded-3xl bg-(--picker-surface) p-1.5 text-foreground outline-none transition-[opacity,scale] duration-150 ease-out [--dot-cutout:var(--picker-surface)] [--picker-surface:color-mix(in_oklab,var(--background),var(--foreground)_9%)] data-ending-style:scale-96 data-starting-style:scale-96 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none"
				>
					<MenuRadioGroup
						aria-label="Your status"
						className="flex"
						value={status}
						onValueChange={(next) => void ownPresenceStore.choose(next)}
					>
						{STATUS_OPTIONS.map((option) => (
							<MenuRadioItem
								key={option.status}
								value={option.status}
								closeOnSelect
								onFocus={(event) => handleItemFocus(event, option.dot)}
								className="flex w-[4.25rem] cursor-pointer flex-col items-center gap-2 rounded-[1.125rem] px-1 pt-3 pb-2.5 text-center text-muted-foreground text-xs leading-tight outline-none focus-visible:outline-2 focus-visible:outline-foreground/60 focus-visible:-outline-offset-2 data-checked:bg-card data-highlighted:bg-card data-checked:font-semibold data-checked:text-foreground data-highlighted:text-foreground data-checked:[--dot-cutout:var(--card)] data-highlighted:[--dot-cutout:var(--card)]"
							>
								<span
									aria-hidden
									className={cn(
										"relative size-3.5 shrink-0",
										presenceDotSurfaceClass(option.dot),
										"shadow-none dark:shadow-none",
									)}
								>
									<PresenceDotCutout state={option.dot} />
								</span>
								{option.label}
							</MenuRadioItem>
						))}
					</MenuRadioGroup>
				</MenuContent>
			</Menu>
		</span>
	);
}
