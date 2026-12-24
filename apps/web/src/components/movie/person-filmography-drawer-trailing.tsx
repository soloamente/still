"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import { ArrowUpRight, X } from "lucide-react";
import Link from "next/link";

import { DetailMotionButtonWrap } from "@/components/movie/detail-motion-pressable";
import { PersonCreditPortrait } from "@/components/movie/person-credit-portrait";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";

/**
 * Top-left of the sheet: who this is, Mobbin-awards style (small mark + name).
 * Hidden while the panel's own name heading is on screen — it only steps in
 * once that heading scrolls away (`visible` from `onNameVisibleChange`).
 */
export function PersonFilmographyDrawerLeading({
	name,
	profilePath,
	visible = true,
}: {
	name: string;
	profilePath: string | null;
	visible?: boolean;
}) {
	return (
		<div
			aria-hidden={visible ? undefined : true}
			className={cn(
				"flex min-w-0 items-center gap-3 transition-[opacity,filter,translate] duration-300 ease-out motion-reduce:transition-none",
				visible
					? "opacity-100 blur-0"
					: "pointer-events-none translate-y-1 opacity-0 blur-[2px]",
			)}
		>
			<span className="relative size-12 shrink-0 overflow-hidden rounded-full bg-background max-sm:size-10">
				<PersonCreditPortrait
					name={name}
					profilePath={profilePath}
					sizes="48px"
				/>
			</span>
			<span className="truncate font-medium text-foreground text-sm sm:text-base">
				{name}
			</span>
		</div>
	);
}

/** Top-right: open the full `/people/[id]` page, and close the sheet. */
export function PersonFilmographyDrawerTrailing({
	personId,
	personName,
	onNavigate,
	onClose,
}: {
	personId: number;
	personName: string;
	onNavigate?: () => void;
	onClose?: () => void;
}) {
	const openFullPageLabel = `Open full page for ${personName}`;

	return (
		<div className="flex shrink-0 items-center gap-1">
			<DetailMotionButtonWrap>
				<Button
					variant="ghost"
					size="pill"
					nativeButton={false}
					className={cn(
						"h-12 rounded-full bg-background px-4 text-muted-foreground",
						"max-sm:size-10 max-sm:justify-center max-sm:gap-0 max-sm:p-0",
						DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
					)}
					aria-label={openFullPageLabel}
					render={<Link href={`/people/${personId}`} />}
					onClick={onNavigate}
				>
					<span className="hidden font-medium text-foreground text-sm sm:inline">
						Open full page
					</span>
					<ArrowUpRight
						className="size-4 shrink-0 text-foreground opacity-90"
						aria-hidden
					/>
				</Button>
			</DetailMotionButtonWrap>
			{onClose ? (
				<DetailMotionButtonWrap>
					<Button
						type="button"
						variant="ghost"
						size="icon-pill"
						onClick={onClose}
						aria-label="Close"
						className={cn(
							"size-12 rounded-full bg-background text-foreground max-sm:size-10",
							DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
						)}
					>
						<X className="size-5" aria-hidden />
					</Button>
				</DetailMotionButtonWrap>
			) : null}
		</div>
	);
}
