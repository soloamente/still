"use client";

import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { SettingsConfirmButton } from "@/components/profile/settings-confirm";
import { useSettingsForm } from "@/components/profile/settings-form-context";
import {
	SETTINGS_PILL_CLASS,
	SETTINGS_PRIMARY_PILL_CLASS,
	SettingsRow,
	SettingsSwitchRow,
} from "@/components/profile/settings-rows";
import {
	fetchMeCompanionStatus,
	issueMeCompanionCode,
	type MeCompanionCode,
	type MeCompanionStatus,
	revokeMeCompanion,
} from "@/lib/me-companion-api";
import { toast } from "@/lib/toast";

/**
 * Settings → Connections: a short pairing code for Sense Companion, and
 * revoking the browsers already paired.
 */
export function MeCompanionPair() {
	const { values, setValue } = useSettingsForm();
	const [status, setStatus] = useState<MeCompanionStatus | null>(null);
	const [loading, setLoading] = useState(true);
	const [code, setCode] = useState<MeCompanionCode | null>(null);
	const [creatingCode, setCreatingCode] = useState(false);

	const refresh = useCallback(async () => {
		setLoading(true);
		try {
			setStatus(await fetchMeCompanionStatus());
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	const handleIssue = async () => {
		setCreatingCode(true);
		const result = await issueMeCompanionCode();
		setCreatingCode(false);
		if (!result.ok) {
			toast.failed(result.message, handleIssue);
			return;
		}
		setCode(result.code);
	};

	// Throwing keeps the confirm open so the patron can try again.
	const handleRevoke = async () => {
		const result = await revokeMeCompanion();
		if (!result.ok) {
			toast.error(result.message);
			throw new Error(result.message);
		}
		setCode(null);
		setStatus({ paired: false, devices: [] });
		toast.success("Browser extension disconnected");
	};

	const deviceCount = status?.devices.length ?? 0;
	const paired = deviceCount > 0;
	const pairedLabel =
		deviceCount === 1 ? "1 browser paired." : `${deviceCount} browsers paired.`;

	return (
		<>
			<SettingsRow
				title="Paired browsers"
				description={
					loading ? (
						"Checking…"
					) : paired ? (
						pairedLabel
					) : (
						<>
							None yet.{" "}
							<Link
								href="/companion"
								className="font-medium text-foreground underline-offset-4 [@media(hover:hover)]:hover:underline"
							>
								Get Sense Companion
							</Link>
							, then pair it with a code.
						</>
					)
				}
				stacked
			>
				<button
					type="button"
					className={cn(
						paired ? SETTINGS_PILL_CLASS : SETTINGS_PRIMARY_PILL_CLASS,
						"min-w-38",
					)}
					disabled={creatingCode}
					onClick={() => void handleIssue()}
				>
					{creatingCode ? "Creating code…" : code ? "New code" : "Get a code"}
				</button>
				{paired ? (
					<SettingsConfirmButton
						className="text-foreground"
						title="Disconnect the extension?"
						description="Every paired browser stops sending what you watch. Pair again with a new code."
						confirmLabel="Disconnect"
						onConfirm={handleRevoke}
					>
						Disconnect
					</SettingsConfirmButton>
				) : null}
			</SettingsRow>
			{code ? (
				<div
					className="mb-3 flex flex-col items-center gap-1.5 rounded-2xl bg-card px-5 py-6 text-center"
					role="status"
				>
					<p className="font-semibold text-3xl text-foreground tabular-nums tracking-[0.2em]">
						{code.code}
					</p>
					<p className="text-pretty text-muted-foreground text-sm">
						Type this in the Sense Companion popup within 10 minutes.
					</p>
				</div>
			) : null}
			<SettingsSwitchRow
				title="Share what I'm watching"
				description="Shows the title you're playing on your profile. Online status follows your Privacy setting."
				checked={values.companionWatchingEnabled}
				onChange={(next) => setValue("companionWatchingEnabled", next)}
			/>
		</>
	);
}
