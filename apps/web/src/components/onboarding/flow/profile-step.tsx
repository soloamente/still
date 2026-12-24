"use client";

import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import { AUTH_INPUT_CLASS } from "@/components/auth/auth-motion-field";
import { OnboardingCover } from "@/components/onboarding/flow/onboarding-cover";
import { OnboardingStepHeading } from "@/components/onboarding/flow/onboarding-step-heading";
import { useOnboardingTone } from "@/components/onboarding/flow/onboarding-tone";
import { PortraitPicker } from "@/components/onboarding/flow/portrait-picker";
import {
	type HandleStatus,
	useHandleIdeas,
	useHandleStatus,
} from "@/components/onboarding/flow/use-handle-field";
import { OnboardingPrimaryButton } from "@/components/onboarding/onboarding-form-controls";
import { CountryFlagIcon } from "@/components/ui/country-flag-icon";
import { StillPopoverSelect } from "@/components/ui/still-popover-select";
import { CATALOG_WATCH_REGION_OPTIONS } from "@/lib/catalog-watch-region-options";
import { normalizeHandleInput } from "@/lib/onboarding-handle";
import {
	type OnboardingTitle,
	onboardingTitleKey,
} from "@/lib/onboarding-title";

const NAME_MAX = 60;
const FIELD_CLASS = cn(AUTH_INPUT_CLASS, "text-center");

const HANDLE_NOTE: Record<HandleStatus, string> = {
	empty: "2 to 24 characters: a to z, numbers, dot, dash or underscore.",
	invalid: "Use 2 to 24 characters: a to z, numbers, dot, dash or underscore.",
	checking: "Checking…",
	available: "That one is free.",
	taken: "That one is taken.",
	unknown: "",
};

const REGION_OPTIONS = CATALOG_WATCH_REGION_OPTIONS.map((option) => ({
	...option,
	icon: <CountryFlagIcon countryCode={option.value} size={20} />,
}));

type ProfileStepProps = {
	displayName: string;
	handle: string;
	savedHandle: string;
	region: string | null;
	imageUrl: string | null;
	isPro: boolean;
	/** Their best rated titles, along the top of the card. */
	covers: readonly OnboardingTitle[];
	isSaving: boolean;
	/** Skipping the rest: this button is the last one. */
	isLast: boolean;
	onChange: (
		change: Partial<{ displayName: string; handle: string; region: string }>,
	) => void;
	onPortrait: (file: File) => void;
	onSubmit: () => void;
};

/** The profile, edited on the card it will become. */
export function ProfileStep({
	displayName,
	handle,
	savedHandle,
	region,
	imageUrl,
	isPro,
	covers,
	isSaving,
	isLast,
	onChange,
	onPortrait,
	onSubmit,
}: ProfileStepProps) {
	const [isUntouched, setIsUntouched] = useState(handle.length === 0);
	const status = useHandleStatus(handle, savedHandle);
	const ideas = useHandleIdeas({
		name: displayName,
		isUntouched,
		isNeeded: isUntouched || status === "taken",
		onSuggest: (idea) => onChange({ handle: idea }),
	});
	useOnboardingTone(covers[0]?.posterUrl ?? null);

	const isReady =
		displayName.trim().length > 0 &&
		(status === "available" || status === "unknown");
	const isBadHandle = status === "taken" || status === "invalid";
	const others = ideas.filter((idea) => idea !== handle);

	return (
		<form
			className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6"
			onSubmit={(event) => {
				event.preventDefault();
				if (isReady && !isSaving) onSubmit();
			}}
		>
			<OnboardingStepHeading title="Make it yours">
				This is how people find you on Sense.
			</OnboardingStepHeading>

			<div className="overflow-hidden rounded-[2rem] bg-card">
				<CoverBand covers={covers} />
				<div
					className={cn(
						"relative flex flex-col items-center gap-4 px-5 pb-6 sm:px-7",
						covers.length > 0 ? "-mt-14" : "pt-7",
					)}
				>
					<PortraitPicker
						imageUrl={imageUrl}
						isPro={isPro}
						name={displayName}
						onPick={onPortrait}
					/>
					<div className="flex w-full flex-col gap-2">
						<input
							aria-label="Your name"
							autoComplete="name"
							className={cn(FIELD_CLASS, "font-semibold")}
							maxLength={NAME_MAX}
							onChange={(event) =>
								onChange({ displayName: event.target.value })
							}
							placeholder="Your name"
							value={displayName}
						/>
						<div className="relative">
							<span
								aria-hidden
								className="absolute inset-y-0 left-4 flex items-center text-muted-foreground"
							>
								@
							</span>
							<input
								aria-describedby="onboarding-handle-note"
								aria-invalid={isBadHandle}
								aria-label="Your handle"
								autoCapitalize="none"
								autoComplete="off"
								className={cn(FIELD_CLASS, "px-10")}
								onChange={(event) => {
									setIsUntouched(false);
									onChange({
										handle: normalizeHandleInput(event.target.value),
									});
								}}
								placeholder="handle"
								spellCheck={false}
								value={handle}
							/>
						</div>
						<p
							className={cn(
								"min-h-5 text-center text-sm",
								isBadHandle ? "text-destructive" : "text-muted-foreground",
							)}
							id="onboarding-handle-note"
							role="status"
						>
							{HANDLE_NOTE[status]}
						</p>
						{others.length > 0 && (status === "taken" || isUntouched) ? (
							<ul
								aria-label="Free handles"
								className="flex flex-wrap justify-center gap-2"
							>
								{others.map((idea) => (
									<li key={idea}>
										<button
											className="h-9 cursor-pointer rounded-full bg-background px-3.5 font-medium text-foreground text-sm transition-transform duration-200 active:scale-95"
											onClick={() => onChange({ handle: idea })}
											type="button"
										>
											@{idea}
										</button>
									</li>
								))}
							</ul>
						) : null}
					</div>
					<div className="flex w-full flex-col gap-2">
						<label
							className="text-center text-muted-foreground text-sm"
							htmlFor="onboarding-region"
						>
							Show where to watch in
						</label>
						<StillPopoverSelect
							id="onboarding-region"
							listAriaLabel="Country"
							onChange={(value) => onChange({ region: value })}
							options={REGION_OPTIONS}
							placeholder="Choose your country"
							value={region ?? ""}
						/>
					</div>
				</div>
			</div>

			<div className="flex flex-col gap-3">
				<OnboardingPrimaryButton
					className="w-full"
					disabled={!isReady || isSaving}
					type="submit"
				>
					{isSaving
						? "Saving…"
						: isLast
							? "Save and open Sense"
							: "Save profile"}
				</OnboardingPrimaryButton>
				<p className="text-pretty text-center text-muted-foreground text-sm">
					Your profile and ratings are public. You can change that in Settings.
				</p>
			</div>
		</form>
	);
}

function CoverBand({ covers }: { covers: readonly OnboardingTitle[] }) {
	if (covers.length === 0) return null;
	return (
		<div aria-hidden className="relative flex h-24 overflow-hidden sm:h-32">
			{covers.map((cover) => (
				<div
					className="h-full min-w-0 flex-1 overflow-hidden"
					key={onboardingTitleKey(cover)}
				>
					<OnboardingCover className="w-full" title={cover} />
				</div>
			))}
			<div className="absolute inset-0 bg-linear-to-t from-card to-card/20" />
		</div>
	);
}
