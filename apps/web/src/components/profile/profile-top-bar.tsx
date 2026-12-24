"use client";

import IconShareIn from "@still/ui/icons/share-in";
import IconShareOut from "@still/ui/icons/share-out";
import { cn } from "@still/ui/lib/utils";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";

import {
	DetailMotionButton,
	DetailMotionLink,
} from "@/components/movie/detail-motion-pressable";
import { useProfileReturn } from "@/components/profile/use-profile-return";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import type { ProfileCategory } from "@/lib/profile-category";
import { toast } from "@/lib/toast";

const CATEGORY_OPTIONS: readonly { id: ProfileCategory; label: string }[] = [
	{ id: "screen", label: "Movies & TV" },
	{ id: "games", label: "Games" },
];

/**
 * Profile sticky header — same shell as `MovieDetailTopBar` (back pill, title, share),
 * plus the **Movies & TV · Games** category pill beside the display name.
 */
export function ProfileTopBar({
	displayName,
	sharePath,
	category,
	onCategoryChange,
}: {
	displayName: string;
	/** Path + query to copy (e.g. `/profile/adgv?tab=movies`). */
	sharePath: string;
	/** Left out where there is nothing to switch between (a private profile). */
	category?: ProfileCategory;
	onCategoryChange?: (category: ProfileCategory) => void;
}) {
	const back = useProfileReturn();
	const [isScrolled, setIsScrolled] = useState(false);
	const [shareCopied, setShareCopied] = useState(false);

	useEffect(() => {
		const onScroll = () => {
			setIsScrolled(window.scrollY > 2);
		};

		onScroll();
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, []);

	/** Raised pill on canvas — matches movie detail + `/home` shortcut chips. */
	const pill = cn(
		"inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 font-medium text-sm transition-colors duration-200 ease-out",
		"bg-card text-foreground [@media(hover:hover)]:hover:bg-muted/35",
		"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
	);

	async function handleShare() {
		const href =
			typeof window !== "undefined"
				? `${window.location.origin}${sharePath}`
				: sharePath;

		try {
			await navigator.clipboard.writeText(href);
			setShareCopied(true);
			window.setTimeout(() => setShareCopied(false), 1600);
		} catch {
			toast.error("Couldn't copy link");
		}
	}

	return (
		<header
			className={cn(
				"sticky top-0 z-30 w-full overflow-visible bg-background",
				"after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-[clamp(7rem,42svh,18rem)] after:bg-[linear-gradient(180deg,var(--background)_0%,color-mix(in_oklab,var(--background)_92%,transparent)_14%,color-mix(in_oklab,var(--background)_68%,transparent)_38%,color-mix(in_oklab,var(--background)_32%,transparent)_68%,transparent_100%)] after:opacity-0 after:transition-opacity after:duration-300 after:ease-out after:content-[''] motion-reduce:after:transition-none",
				isScrolled && "after:opacity-100",
			)}
		>
			{/* auto | minmax(0,1fr) | auto — title fills space between pills and ellipsizes. */}
			<div className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-2 sm:px-3">
				<div className="flex min-w-0 justify-start">
					<DetailMotionLink
						href={back.href}
						aria-label={back.label}
						className={cn(
							pill,
							// Icon-only square below `sm` so the name + category pill fit.
							"max-w-full max-sm:size-10 max-sm:justify-center max-sm:p-0 sm:pl-3",
						)}
					>
						<IconShareIn size="20px" className="shrink-0 opacity-90" />
						<span className="truncate max-sm:sr-only">{back.label}</span>
					</DetailMotionLink>
				</div>
				<div className="flex min-w-0 items-center justify-center gap-2 px-1">
					{/* Name shrinks and ellipsizes first; the category pill never shrinks. */}
					<p
						className="min-w-0 truncate font-medium text-foreground text-sm"
						title={displayName}
					>
						{displayName}
					</p>
					{category && onCategoryChange ? (
						<SegmentedPillToolbar
							layoutId="profile-category-pill"
							aria-label="Profile category"
							value={category}
							onChange={onCategoryChange}
							options={CATEGORY_OPTIONS}
							compact
							optionClassName="whitespace-nowrap px-2.5 sm:px-3.5"
							className="w-fit max-w-none shrink-0 flex-nowrap"
						/>
					) : null}
				</div>
				<div className="flex min-w-0 items-center justify-end gap-2">
					<DetailMotionButton
						type="button"
						className={cn(
							pill,
							"max-sm:size-10 max-sm:justify-center max-sm:p-0 sm:pr-3",
						)}
						onClick={() => void handleShare()}
						aria-label={
							shareCopied ? "Link copied" : `Copy link for ${displayName}`
						}
						iconSwapKey={shareCopied ? "copied" : "share"}
					>
						<span className="max-sm:sr-only">
							{shareCopied ? "Copied" : "Share"}
						</span>
						{shareCopied ? (
							<Check className="size-4 shrink-0 opacity-90" aria-hidden />
						) : (
							<IconShareOut size="20px" className="shrink-0 opacity-90" />
						)}
					</DetailMotionButton>
				</div>
			</div>
		</header>
	);
}
