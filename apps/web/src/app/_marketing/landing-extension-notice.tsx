"use client";

import { CheckGlyph12 } from "@still/ui/icons/nucleo-ui/CheckGlyph12";
import { cn } from "@still/ui/lib/utils";
import { useEffect, useRef, useState } from "react";

import { formatLogRatingDisplay } from "@/lib/log-rating";

import { LandingRating } from "./landing-rating";

const BUTTON_CLASS =
	"rounded-full px-3.5 py-2 transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/60 active:opacity-85";

/**
 * What the extension shows over the player after it logs a title. It starts
 * without a score, and Save waits for one, as in the extension.
 */
export function LandingExtensionNotice({
	status,
	ask,
	dismiss,
	save,
	onRate,
	className,
}: {
	status: string;
	ask: string;
	dismiss: string;
	save: string;
	/** Called with the score when it is saved. */
	onRate?: (rating: number) => void;
	className?: string;
}) {
	const [rating, setRating] = useState<number | null>(null);
	const [answer, setAnswer] = useState<"saved" | "dismissed" | null>(null);
	const statusRef = useRef<HTMLDivElement>(null);

	// The buttons are gone after an answer, so the keyboard lands on the result.
	useEffect(() => {
		if (answer) statusRef.current?.focus({ preventScroll: true });
	}, [answer]);

	return (
		<div
			className={cn(
				"rounded-[1.125rem] bg-card p-3.5 text-left font-sans font-semibold text-foreground text-sm",
				answer ? "w-fit" : "w-full max-w-80",
				className,
			)}
		>
			<div
				ref={statusRef}
				tabIndex={-1}
				className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/60 focus-visible:ring-offset-4 focus-visible:ring-offset-card"
			>
				<p className="flex items-center gap-2">
					<CheckGlyph12
						aria-hidden
						className="size-4 shrink-0 text-[#3dcc7a]"
					/>
					{status}
				</p>
				{answer === "saved" && rating != null ? (
					<p className="mt-1.5 font-medium text-[0.8125rem] text-muted-foreground tabular-nums">
						Rated {formatLogRatingDisplay(rating)}
					</p>
				) : null}
			</div>
			{answer ? null : (
				<>
					<p className="mt-2.5 font-medium text-[0.8125rem] text-muted-foreground">
						{ask}
					</p>
					<LandingRating
						onRate={setRating}
						ariaLabel={ask}
						showEndLabels={false}
						className="mt-2.5 rounded-full p-1.5"
					/>
					<div className="mt-3 flex justify-end gap-2 text-[0.8125rem]">
						<button
							type="button"
							onClick={() => setAnswer("dismissed")}
							className={cn(
								BUTTON_CLASS,
								"font-medium text-muted-foreground [@media(hover:hover)]:hover:text-foreground",
							)}
						>
							{dismiss}
						</button>
						<button
							type="button"
							disabled={rating == null}
							onClick={() => {
								if (rating == null) return;
								setAnswer("saved");
								onRate?.(rating);
							}}
							className={cn(
								BUTTON_CLASS,
								"bg-foreground text-card disabled:opacity-45",
							)}
						>
							{save}
						</button>
					</div>
				</>
			)}
		</div>
	);
}
