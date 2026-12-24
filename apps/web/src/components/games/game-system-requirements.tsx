"use client";

import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";
import {
	type GameRequirementRow,
	parseGameRequirements,
} from "@/lib/game-requirements";

function findValue(
	rows: readonly GameRequirementRow[],
	label: string,
): string | null {
	return (
		rows.find((row) => row.label.toLowerCase() === label.toLowerCase())
			?.value ?? null
	);
}

/** Short at-a-glance pills from the minimum spec (memory, storage, OS). */
function summaryPills(rows: readonly GameRequirementRow[]): string[] {
	const pills: string[] = [];
	const memory = findValue(rows, "Memory");
	if (memory) pills.push(`${memory} minimum`);
	const storage = findValue(rows, "Storage");
	if (storage) pills.push(storage.replace(/\s*available space/i, " storage"));
	const os = findValue(rows, "OS");
	if (os) pills.push(os);
	return pills;
}

type RequirementsTier = "minimum" | "recommended";

function TierChip({ tier }: { tier: "minimum" | "recommended" }) {
	return tier === "recommended" ? (
		<span className="inline-flex h-6 items-center rounded-full bg-foreground px-2.5 font-semibold text-[0.6875rem] text-background uppercase tracking-wide">
			Recommended
		</span>
	) : (
		<span className="inline-flex h-6 items-center rounded-full bg-card px-2.5 font-medium text-[0.6875rem] text-foreground/75 uppercase tracking-wide">
			Minimum
		</span>
	);
}

/**
 * Recommended is the spec to aim for, so it gets the brightest tile; Minimum
 * recedes toward the card. Mixed from theme colors, no borders (surface depth only).
 */
const REQUIREMENTS_CARD_SURFACE_CLASS: Record<
	"minimum" | "recommended",
	string
> = {
	recommended:
		"bg-[color-mix(in_oklab,var(--background),var(--foreground)_6%)]",
	minimum: "bg-background/50",
};

function RequirementsCard({
	tier,
	rows,
	className,
}: {
	tier: RequirementsTier;
	rows: readonly GameRequirementRow[];
	className?: string;
}) {
	return (
		<li
			className={cn(
				"flex min-w-0 flex-col gap-5 rounded-3xl p-5 text-left sm:p-6",
				REQUIREMENTS_CARD_SURFACE_CLASS[tier],
				className,
			)}
		>
			<div className="flex items-center justify-between gap-3">
				<h3 className="font-semibold text-base text-foreground">
					{tier === "recommended" ? "To play well" : "To run it"}
				</h3>
				<TierChip tier={tier} />
			</div>
			<dl className="flex flex-col gap-3.5">
				{rows.map((row) => (
					<div key={`${row.label}:${row.value}`} className="min-w-0">
						<dt className="font-medium text-[0.6875rem] text-muted-foreground uppercase tracking-wide">
							{row.label}
						</dt>
						<dd className="mt-0.5 text-pretty text-foreground text-sm leading-snug">
							{row.value}
						</dd>
					</div>
				))}
			</dl>
		</li>
	);
}

const TIER_OPTIONS: { id: RequirementsTier; label: string }[] = [
	{ id: "minimum", label: "Minimum" },
	{ id: "recommended", label: "Recommended" },
];

type RequirementsPlatform = "windows" | "mac" | "linux";

const PLATFORM_LABEL: Record<RequirementsPlatform, string> = {
	windows: "Windows",
	mac: "macOS",
	linux: "Linux",
};

const PLATFORM_ORDER: readonly RequirementsPlatform[] = [
	"windows",
	"mac",
	"linux",
];

type RequirementsText = { minimum?: string; recommended?: string };

function joinPlatforms(labels: readonly string[]): string {
	if (labels.length <= 1) return labels[0] ?? "";
	return `${labels.slice(0, -1).join(", ")} & ${labels.at(-1)}`;
}

/**
 * Info-tab requirements, laid out like Awards & festivals on film
 * pages: per-OS tabs when Steam lists more than one, a summary pill row, then
 * one raised card per tier. A PC game with nothing listed gets an empty state.
 */
export function GameSystemRequirements({
	requirements,
	requirementsByPlatform,
	pcPlatforms,
}: {
	/** Windows requirements from rows cached before per-OS requirements. */
	requirements: RequirementsText | null;
	requirementsByPlatform: Partial<
		Record<RequirementsPlatform, RequirementsText>
	> | null;
	/** PC operating systems the game is on (IGDB) — empty for console-only games. */
	pcPlatforms: readonly string[];
}) {
	const byPlatform: Partial<Record<RequirementsPlatform, RequirementsText>> =
		requirementsByPlatform && Object.keys(requirementsByPlatform).length
			? requirementsByPlatform
			: requirements
				? { windows: requirements }
				: {};
	const available = PLATFORM_ORDER.filter((platform) => {
		const text = byPlatform[platform];
		return Boolean(
			parseGameRequirements(text?.minimum).length ||
				parseGameRequirements(text?.recommended).length,
		);
	});
	const [selected, setSelected] = useState<RequirementsPlatform>(
		available[0] ?? "windows",
	);
	/** Phones show one spec at a time; both sit side by side from `sm`. */
	const [phoneTier, setPhoneTier] = useState<RequirementsTier>("minimum");
	const platform = available.includes(selected)
		? selected
		: (available[0] ?? "windows");
	const minimum = parseGameRequirements(byPlatform[platform]?.minimum);
	const recommended = parseGameRequirements(byPlatform[platform]?.recommended);
	const hasBothTiers = minimum.length > 0 && recommended.length > 0;
	const phoneHidden = (tier: RequirementsTier) =>
		hasBothTiers && phoneTier !== tier ? "max-sm:hidden" : undefined;
	const pills = summaryPills(minimum.length ? minimum : recommended);
	const hasRequirements = available.length > 0;
	const showSection = hasRequirements || pcPlatforms.length > 0;
	const subtitle = hasRequirements
		? `${joinPlatforms(available.map((p) => PLATFORM_LABEL[p]))} · from Steam`
		: joinPlatforms(pcPlatforms);

	return (
		<>
			{showSection ? (
				<MovieDetailBodySection title="System requirements" subtitle={subtitle}>
					{hasRequirements ? (
						<div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-8">
							{available.length > 1 ? (
								<SegmentedPillToolbar
									layoutId="game-requirements-platform"
									aria-label="Requirements for"
									value={platform}
									onChange={setSelected}
									options={available.map((id) => ({
										id,
										label: PLATFORM_LABEL[id],
									}))}
								/>
							) : null}
							{pills.length ? (
								<ul
									className="flex flex-wrap items-center justify-center gap-2"
									aria-label="Requirements at a glance"
								>
									{pills.map((pill, index) => (
										<li
											key={pill}
											className={cn(
												"inline-flex h-9 max-w-full items-center truncate rounded-full px-4 text-sm",
												index === 0
													? "bg-foreground font-semibold text-background"
													: "bg-background font-medium text-foreground",
											)}
										>
											{pill}
										</li>
									))}
								</ul>
							) : null}
							{hasBothTiers ? (
								<div className="sm:hidden">
									<SegmentedPillToolbar
										layoutId="game-requirements-tier"
										aria-label="Spec to show"
										value={phoneTier}
										onChange={setPhoneTier}
										options={TIER_OPTIONS}
									/>
								</div>
							) : null}
							<ul
								className={cn(
									"grid w-full grid-cols-1 gap-3 sm:gap-4",
									hasBothTiers ? "sm:grid-cols-2" : "mx-auto max-w-md",
								)}
							>
								{minimum.length ? (
									<RequirementsCard
										tier="minimum"
										rows={minimum}
										className={phoneHidden("minimum")}
									/>
								) : null}
								{recommended.length ? (
									<RequirementsCard
										tier="recommended"
										rows={recommended}
										className={phoneHidden("recommended")}
									/>
								) : null}
							</ul>
						</div>
					) : (
						<div className="mx-auto flex w-full max-w-md flex-col items-center gap-2 rounded-3xl bg-background px-6 py-10 text-center">
							<p className="font-semibold text-base text-foreground">
								No requirements listed yet
							</p>
							<p className="text-balance text-muted-foreground text-sm leading-relaxed">
								Steam hasn't published what you need to run this on{" "}
								{joinPlatforms(pcPlatforms)}.
							</p>
						</div>
					)}
				</MovieDetailBodySection>
			) : null}
		</>
	);
}
