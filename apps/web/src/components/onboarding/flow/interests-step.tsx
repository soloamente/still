"use client";

import { CheckGlyph12 } from "@still/ui/icons/nucleo-ui/CheckGlyph12";
import { cn } from "@still/ui/lib/utils";
import { OnboardingCover } from "@/components/onboarding/flow/onboarding-cover";
import { OnboardingStepHeading } from "@/components/onboarding/flow/onboarding-step-heading";
import { OnboardingPrimaryButton } from "@/components/onboarding/onboarding-form-controls";
import {
	ONBOARDING_IMPORT_LIVE_SOURCES,
	ONBOARDING_IMPORT_SOURCE_LABEL,
	type OnboardingImportLiveSource,
} from "@/lib/onboarding-import-queue";
import {
	ONBOARDING_KINDS,
	type OnboardingDeck,
	type OnboardingKind,
	type OnboardingTitle,
} from "@/lib/onboarding-title";

const TILES: Record<
	OnboardingKind,
	{ label: string; lane: keyof OnboardingDeck }
> = {
	movie: { label: "Films", lane: "movies" },
	tv: { label: "Shows", lane: "shows" },
	game: { label: "Games", lane: "games" },
};

/** Left, right, then front, so the last one sits on top. */
const FAN = [
	"-translate-x-[42%] -rotate-9 [@media(hover:hover)]:group-hover:-translate-x-[56%] [@media(hover:hover)]:group-hover:-rotate-12",
	"translate-x-[42%] rotate-9 [@media(hover:hover)]:group-hover:translate-x-[56%] [@media(hover:hover)]:group-hover:rotate-12",
	"-translate-y-1 [@media(hover:hover)]:group-hover:-translate-y-2",
] as const;

type InterestsStepProps = {
	deck: OnboardingDeck | null;
	interests: readonly OnboardingKind[];
	onToggle: (kind: OnboardingKind) => void;
	onImport: (source: OnboardingImportLiveSource) => void;
	onContinue: () => void;
};

export function InterestsStep({
	deck,
	interests,
	onToggle,
	onImport,
	onContinue,
}: InterestsStepProps) {
	return (
		<div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 sm:gap-8">
			<OnboardingStepHeading title="What are you into?">
				Pick one or more. Next you'll rate a few titles you know.
			</OnboardingStepHeading>

			<fieldset className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
				<legend className="sr-only">Your interests</legend>
				{ONBOARDING_KINDS.map((kind) => (
					<InterestTile
						covers={deck?.[TILES[kind].lane].slice(0, FAN.length) ?? []}
						isPicked={interests.includes(kind)}
						key={kind}
						label={TILES[kind].label}
						onToggle={() => onToggle(kind)}
					/>
				))}
			</fieldset>

			<OnboardingPrimaryButton
				className="w-full max-w-sm"
				disabled={interests.length === 0}
				onClick={onContinue}
			>
				Start rating
			</OnboardingPrimaryButton>

			<div className="flex flex-col items-center gap-3">
				<p className="text-muted-foreground text-sm">
					Already keep a diary? Bring it with you.
				</p>
				<div className="flex gap-2">
					{ONBOARDING_IMPORT_LIVE_SOURCES.map((source) => (
						<button
							aria-label={`Import from ${ONBOARDING_IMPORT_SOURCE_LABEL[source]}`}
							className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full bg-card pr-5 pl-2 font-medium text-foreground text-sm transition-transform duration-200 active:scale-[0.97]"
							key={source}
							onClick={() => onImport(source)}
							type="button"
						>
							{/* biome-ignore lint/performance/noImgElement: small local brand mark. */}
							<img
								alt=""
								className="size-7 rounded-full object-cover"
								height={28}
								src={`/import-sources/${source}.png`}
								width={28}
							/>
							{ONBOARDING_IMPORT_SOURCE_LABEL[source]}
						</button>
					))}
				</div>
			</div>
		</div>
	);
}

function InterestTile({
	label,
	covers,
	isPicked,
	onToggle,
}: {
	label: string;
	covers: readonly OnboardingTitle[];
	isPicked: boolean;
	onToggle: () => void;
}) {
	// The best known title goes in front, so it is drawn last.
	const [front, left, right] = covers;
	const fan = [left, right, front];
	return (
		<button
			aria-pressed={isPicked}
			className={cn(
				"group relative flex h-24 cursor-pointer items-center gap-6 overflow-hidden rounded-[2rem] px-6 transition-[background-color,transform] duration-300 active:scale-[0.98] sm:h-72 sm:flex-col sm:justify-end sm:gap-5 sm:px-4 sm:pb-6",
				isPicked ? "bg-foreground/16" : "bg-card",
			)}
			onClick={onToggle}
			type="button"
		>
			<span className="order-2 ml-auto grid w-32 place-items-center sm:order-none sm:mx-auto sm:w-full sm:flex-1">
				{fan.map((cover, index) =>
					cover ? (
						<OnboardingCover
							className={cn(
								"w-12 rounded-lg transition-transform duration-400 ease-out [grid-area:1/1] sm:w-26 sm:rounded-2xl",
								FAN[index],
							)}
							isEager
							key={cover.id}
							title={cover}
						/>
					) : null,
				)}
			</span>
			<span className="flex items-center gap-2.5 font-semibold text-foreground text-xl tracking-tight">
				<span
					aria-hidden
					className={cn(
						"flex size-6 items-center justify-center rounded-full transition-colors duration-200",
						isPicked
							? "bg-foreground text-background"
							: "bg-foreground/12 text-transparent",
					)}
				>
					<CheckGlyph12 className="size-3" />
				</span>
				{label}
			</span>
		</button>
	);
}
