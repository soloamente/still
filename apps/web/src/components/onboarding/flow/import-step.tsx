"use client";

import { type ComponentType, useState } from "react";
import { OnboardingStepHeading } from "@/components/onboarding/flow/onboarding-step-heading";
import {
	OnboardingPrimaryButton,
	OnboardingSecondaryButton,
} from "@/components/onboarding/onboarding-form-controls";
import { AnilistImportPanel } from "@/components/profile/anilist-import-panel";
import type { ImportPanelRunner } from "@/components/profile/import-panel-runner";
import { LetterboxdImportPanel } from "@/components/profile/letterboxd-import-panel";
import type { OnboardingImportLiveSource } from "@/lib/onboarding-import-queue";

export type OnboardingImportPanelProps = {
	source: OnboardingImportLiveSource;
	onImported: () => void;
	onRunnerChange: (runner: ImportPanelRunner) => void;
};

const COPY: Record<
	OnboardingImportLiveSource,
	{ title: string; description: string }
> = {
	letterboxd: {
		title: "Bring your Letterboxd diary",
		description:
			"In Letterboxd, open Settings, then Data, and export. Add the CSV files here.",
	},
	anilist: {
		title: "Bring your Anilist library",
		description: "Add the JSON file from your Anilist export.",
	},
};

/** The real import. The preview page passes a stand-in instead. */
export function LiveImportPanel({
	source,
	...props
}: OnboardingImportPanelProps) {
	return source === "letterboxd" ? (
		<LetterboxdImportPanel {...props} variant="onboarding" />
	) : (
		<AnilistImportPanel {...props} variant="onboarding" />
	);
}

export function ImportStep({
	source,
	ImportPanel,
	onImported,
	onCancel,
}: {
	source: OnboardingImportLiveSource;
	ImportPanel: ComponentType<OnboardingImportPanelProps>;
	onImported: () => void;
	onCancel: () => void;
}) {
	const [runner, setRunner] = useState<ImportPanelRunner | null>(null);
	const { title, description } = COPY[source];
	const isImporting = runner?.isImporting === true;

	return (
		<div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6">
			<OnboardingStepHeading title={title}>{description}</OnboardingStepHeading>
			<div className="rounded-[2rem] bg-card p-5 sm:p-6">
				<ImportPanel
					onImported={onImported}
					onRunnerChange={setRunner}
					source={source}
				/>
			</div>
			<div className="flex flex-col gap-2">
				<OnboardingPrimaryButton
					className="w-full"
					disabled={!runner?.canImport || isImporting}
					onClick={() => void runner?.runImport()}
				>
					{isImporting ? "Importing…" : "Import"}
				</OnboardingPrimaryButton>
				<OnboardingSecondaryButton
					className="w-full"
					disabled={isImporting}
					nested
					onClick={onCancel}
				>
					Rate by hand instead
				</OnboardingSecondaryButton>
			</div>
		</div>
	);
}
