"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { MePreferenceToggle } from "@/components/profile/me-preference-toggle";
import { MeSettingsPanel } from "@/components/profile/me-settings-layout";
import { useSettingsForm } from "@/components/profile/settings-form-context";
import { api } from "@/lib/api";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import {
	mergeSteamPublishReviewOnLogPref,
	readSteamPublishReviewOnLogPref,
} from "@/lib/profile-preferences";
import { stillApiOrigin } from "@/lib/still-api-origin";

type SteamStatus = { connected: boolean };

/**
 * Settings → Profile — link Steam for review sync and the publish-on-log preference.
 */
export function MeSteamConnect({
	surface = "panel",
	className,
}: {
	surface?: "panel" | "plain";
	className?: string;
} = {}) {
	const { profile } = useSettingsForm();
	const [status, setStatus] = useState<SteamStatus | null>(null);
	const [loading, setLoading] = useState(true);
	const [connecting, setConnecting] = useState(false);
	const [publishOnLog, setPublishOnLog] = useState(() =>
		readSteamPublishReviewOnLogPref(profile.preferences ?? null),
	);
	const [savingPref, setSavingPref] = useState(false);

	const refreshStatus = useCallback(async () => {
		setLoading(true);
		try {
			const res = await fetch(`${stillApiOrigin()}/api/games/steam/status`, {
				credentials: "include",
				cache: "no-store",
			});
			if (!res.ok) {
				setStatus({ connected: false });
				return;
			}
			setStatus((await res.json()) as SteamStatus);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void refreshStatus();
	}, [refreshStatus]);

	const body = (
		<>
			<div className="rounded-2xl bg-card px-5 py-6 sm:px-6">
				<p className="text-pretty text-muted-foreground text-sm leading-relaxed">
					Connect Steam to bring your own review text into Sense when you log a
					game, or publish it from a game page.
				</p>
				<div className="mt-4 flex flex-wrap items-center gap-3">
					<span className="text-foreground text-sm">
						{loading
							? "Checking connection…"
							: status?.connected
								? "Steam connected"
								: "Steam not connected"}
					</span>
					<Button
						type="button"
						variant="secondary"
						size="pill"
						className={cn(DETAIL_CANVAS_ON_CARD_HOVER_CLASS)}
						disabled={connecting || loading}
						onClick={() => {
							setConnecting(true);
							window.location.href = `${stillApiOrigin()}/api/games/steam/connect`;
						}}
					>
						{connecting ? (
							<Loader2 className="size-4 animate-spin" aria-hidden />
						) : null}
						{status?.connected ? "Reconnect Steam" : "Connect Steam"}
					</Button>
				</div>
			</div>
			<MePreferenceToggle
				id="steam-publish-on-log"
				checked={publishOnLog}
				disabled={savingPref}
				onChange={async (next) => {
					setPublishOnLog(next);
					setSavingPref(true);
					try {
						const merged = mergeSteamPublishReviewOnLogPref(
							(profile.preferences ?? {}) as Record<string, unknown>,
							next,
						);
						await api.api.profiles.me.patch({ preferences: merged });
					} catch {
						setPublishOnLog(!next);
						toast.error("Could not save Steam preference");
					} finally {
						setSavingPref(false);
					}
				}}
				title="Publish my Steam review when I log a game"
				description="When on, logging a game also imports your Steam review for that title if you have one."
				offLabel="Off"
				onLabel="On"
			/>
		</>
	);

	if (surface === "plain") {
		return (
			<div className={cn("flex flex-col space-y-6", className)}>{body}</div>
		);
	}

	return (
		<MeSettingsPanel className={cn("space-y-6", className)}>
			{body}
		</MeSettingsPanel>
	);
}
