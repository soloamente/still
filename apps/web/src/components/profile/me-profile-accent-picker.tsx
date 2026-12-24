"use client";

import { cn } from "@still/ui/lib/utils";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import Link from "next/link";
import { useState } from "react";

import { listingDetailHeroTintColor } from "@/components/detail/listing-detail-hero-art";
import { MeCustomAccentPicker } from "@/components/profile/me-custom-accent-picker";
import {
	type CustomProfileAccent,
	isCustomProfileAccent,
	isProfileAccentId,
	PROFILE_ACCENT_PRESETS,
	type ProfileAccent,
	type ProfileAccentId,
	profileAccentHex,
} from "@/lib/profile-appearance";

const NO_ACCENT = "none";
const CUSTOM_ACCENT = "custom";
/** Where the custom picker starts when there is no accent to start from. */
const FIRST_CUSTOM_COLOR: CustomProfileAccent = "#4a72d8";

const ACCENT_OPTIONS: readonly {
	value: ProfileAccentId | typeof NO_ACCENT;
	label: string;
	hex: string | null;
}[] = [
	{ value: NO_ACCENT, label: "None", hex: null },
	...(
		Object.entries(PROFILE_ACCENT_PRESETS) as [
			ProfileAccentId,
			{ label: string; hex: string },
		][]
	).map(([value, { label, hex }]) => ({ value, label, hex })),
];

/** Miniature profile page: the portrait dot over the tint visitors will see. */
function AccentPagePreview({
	hex,
	className,
}: {
	hex: string | null;
	className?: string;
}) {
	return (
		<span
			aria-hidden
			className={cn(
				"flex h-16 w-full items-center justify-center rounded-lg bg-background",
				className,
			)}
			style={
				hex
					? {
							backgroundImage: `linear-gradient(180deg, ${listingDetailHeroTintColor(hex)} 40%, var(--card))`,
						}
					: undefined
			}
		>
			<span
				className="size-6 rounded-full bg-foreground/15"
				style={hex ? { backgroundColor: hex } : undefined}
			/>
		</span>
	);
}

function SelectedDot({ className }: { className?: string }) {
	return (
		<span
			aria-hidden
			className={cn("size-2 shrink-0 rounded-full bg-foreground", className)}
		/>
	);
}

/** Color of the patron's public profile page. Saved with the rest of Settings. */
export function MeProfileAccentPicker({
	value,
	onChange,
	locked,
}: {
	value: ProfileAccent | null;
	onChange: (next: ProfileAccent | null) => void;
	/** The plan does not include profile accents. */
	locked: boolean;
}) {
	const custom = isCustomProfileAccent(value) ? value : null;
	// Remembered while another tile is picked, so going back keeps the mix.
	const [lastCustom, setLastCustom] = useState(custom);
	const selectedValue = custom ? CUSTOM_ACCENT : (value ?? NO_ACCENT);
	const customSelected = selectedValue === CUSTOM_ACCENT;

	const pickCustom = (next: CustomProfileAccent) => {
		setLastCustom(next);
		onChange(next);
	};

	const pick = (next: string | null) => {
		if (next === CUSTOM_ACCENT) {
			const start = value ? profileAccentHex(value) : FIRST_CUSTOM_COLOR;
			pickCustom(lastCustom ?? (start as CustomProfileAccent));
			return;
		}
		onChange(isProfileAccentId(next) ? next : null);
	};

	const tileClass = (selected: boolean) =>
		cn(
			"flex rounded-xl bg-card p-2.5 text-left font-medium text-sm transition-colors duration-200 ease-out motion-reduce:transition-none",
			"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
			locked ? "cursor-not-allowed opacity-55" : "cursor-pointer",
			selected ? "bg-foreground/8 text-foreground" : "text-muted-foreground",
			!locked &&
				!selected &&
				"[@media(hover:hover)]:hover:bg-foreground/5 [@media(hover:hover)]:hover:text-foreground/90",
		);

	return (
		<div className="flex flex-col gap-4">
			{locked ? (
				<p className="px-2 pt-2 text-muted-foreground text-sm">
					Profile accents come with Immersed.{" "}
					<Link
						href="/pricing#immersed"
						className="font-medium text-foreground underline-offset-4 [@media(hover:hover)]:hover:underline"
					>
						Upgrade
					</Link>
				</p>
			) : null}
			<RadioGroup
				aria-label="Profile accent"
				value={selectedValue}
				onValueChange={pick}
				disabled={locked}
				className="grid grid-cols-2 gap-3 sm:grid-cols-5"
			>
				{ACCENT_OPTIONS.map((option) => {
					const selected = option.value === selectedValue;
					return (
						<Radio
							key={option.value}
							value={option.value}
							className={cn("flex-col gap-2.5", tileClass(selected))}
						>
							<AccentPagePreview hex={option.hex} />
							<span className="flex items-center justify-between gap-2 px-1">
								{option.label}
								{selected ? <SelectedDot /> : null}
							</span>
						</Radio>
					);
				})}
				<Radio
					value={CUSTOM_ACCENT}
					className={cn(
						"col-span-full items-center gap-3",
						tileClass(customSelected),
					)}
				>
					<AccentPagePreview
						hex={custom ?? lastCustom}
						className="h-12 w-20 shrink-0"
					/>
					<span className="flex min-w-0 flex-1 flex-col gap-0.5">
						Custom
						<span className="font-normal text-muted-foreground">
							Mix your own color or enter a hex code
						</span>
					</span>
					{customSelected ? <SelectedDot className="mr-1" /> : null}
				</Radio>
			</RadioGroup>
			{custom && !locked ? (
				<MeCustomAccentPicker value={custom} onChange={pickCustom} />
			) : null}
		</div>
	);
}
