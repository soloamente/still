"use client";

import { Button } from "@still/ui/components/button";
import { CircleWarningGlyph18 } from "@still/ui/icons/nucleo-ui/CircleWarningGlyph18";
import { Loader4Glyph18 } from "@still/ui/icons/nucleo-ui/Loader4Glyph18";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { MeDiscordLinkStatus } from "@/components/profile/me-discord-link-status";
import { SettingsConfirmButton } from "@/components/profile/settings-confirm";
import { useSettingsForm } from "@/components/profile/settings-form-context";
import { SettingsSwitchRow } from "@/components/profile/settings-rows";
import { authClient } from "@/lib/auth-client";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { resolveDiscordLinkVisualState } from "@/lib/discord-link-status";
import {
	disconnectMeDiscord,
	fetchMeDiscordStatus,
	finishMeDiscordSetup,
	type MeDiscordStatusResponse,
} from "@/lib/me-discord-api";
import { toast } from "@/lib/toast";

const DISCORD_SETTINGS_CALLBACK_PATH = "/me/settings/connections";

/** Idle collapses to zero width so Connect / Finish setup have no empty icon gap. */
function DiscordActionSpinner({ active }: { active: boolean }) {
	return (
		<span
			className={cn(
				"t-icon-swap shrink-0",
				active
					? "mr-2 size-4"
					: "pointer-events-none mr-0 size-0 overflow-hidden",
			)}
			data-state={active ? "b" : "a"}
			aria-hidden
		>
			<span className="t-icon size-4" data-icon="a" />
			<span className="t-icon flex items-center justify-center" data-icon="b">
				<Loader4Glyph18 aria-hidden className="size-4 animate-spin" />
			</span>
		</span>
	);
}

/**
 * Settings → Connections Discord — production-off teaser, Pro lock, or connect flow.
 * Production-off uses `GET /api/me/discord/status` `featureEnabled` (no funding API).
 */
export function MeDiscordConnect() {
	const router = useRouter();
	const { profile, values, setValue } = useSettingsForm();

	const [status, setStatus] = useState<MeDiscordStatusResponse | null>(null);
	const [loading, setLoading] = useState(true);
	const [connecting, setConnecting] = useState(false);
	const [finishingSetup, setFinishingSetup] = useState(false);

	const refreshData = useCallback(async () => {
		setLoading(true);
		try {
			// Production-off vs connect UI is `featureEnabled` on this payload — no funding fetch.
			setStatus(await fetchMeDiscordStatus());
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void refreshData();
	}, [refreshData]);

	// Keep panel height stable while status resolves — diagram skeleton, not a progress bar.
	if (loading) {
		return (
			<div className="space-y-4" aria-busy="true" aria-live="polite">
				<span className="sr-only">Loading Discord activity settings</span>
				<div className="overflow-hidden rounded-2xl bg-card">
					<div className="flex items-center justify-between gap-3 px-5 py-6 sm:px-6">
						<div className="size-12 animate-pulse rounded-2xl bg-background" />
						<div className="h-px min-w-8 flex-1 bg-background" />
						<div className="h-6 w-24 animate-pulse rounded-full bg-background" />
						<div className="h-px min-w-8 flex-1 bg-background" />
						<div className="size-12 animate-pulse rounded-2xl bg-background" />
					</div>
					<div className="flex items-center justify-between gap-3 px-5 pt-1 pb-4 sm:px-6">
						<div className="h-4 w-48 animate-pulse rounded-md bg-background" />
						<div className="h-11 w-36 animate-pulse rounded-full bg-background" />
					</div>
				</div>
			</div>
		);
	}

	const productionEnabled = status?.featureEnabled === true;
	const canUseDiscordActivity = status?.canUseDiscordActivity === true;

	const handleConnect = async () => {
		if (!canUseDiscordActivity) return;

		setConnecting(true);
		try {
			await authClient.linkSocial({
				provider: "discord",
				// Sign-in only asks for identify/email; joining the Presence guild
				// is what this Settings link is for.
				scopes: ["guilds.join"],
				callbackURL: `${window.location.origin}${DISCORD_SETTINGS_CALLBACK_PATH}`,
			});
		} catch (error) {
			console.error("[MeDiscordConnect] linkSocial failed", error);
			toast.error("Couldn't open Discord sign-in");
			setConnecting(false);
		}
	};

	const handleFinishSetup = async () => {
		setFinishingSetup(true);
		try {
			const result = await finishMeDiscordSetup();
			if (!result.ok) {
				toast.error(result.message);
				return;
			}
			if (result.guildJoined) {
				toast.success("Discord setup complete");
			} else {
				toast.error("Still couldn't add you to the presence guild. Try again.");
			}
			await refreshData();
			router.refresh();
		} finally {
			setFinishingSetup(false);
		}
	};

	// Throwing keeps the confirm open so the patron can try again.
	const handleDisconnect = async () => {
		const result = await disconnectMeDiscord();
		if (!result.ok) {
			toast.error(result.message);
			throw new Error(result.message);
		}
		toast.success("Discord disconnected");
		await refreshData();
		router.refresh();
	};

	const linkStatusProps = {
		handle: profile.handle,
		displayName: profile.displayName,
		hasAvatar: Boolean(profile.hasAvatar),
		discordUsername: status?.discordUsername ?? null,
	};

	const pricingLink = (label: string) => (
		<Link
			href="/pricing"
			className={cn(
				"inline-flex h-11 w-fit shrink-0 items-center justify-center rounded-full bg-background px-6 font-medium text-foreground text-sm",
				DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
			)}
		>
			{label}
		</Link>
	);

	// Production off: same Sense ↔ Discord diagram + Pro CTA — no OAuth, no funding bar.
	if (!productionEnabled) {
		return (
			<MeDiscordLinkStatus
				state="pending"
				{...linkStatusProps}
				footerAction={pricingLink("Support with Pro")}
			/>
		);
	}

	// Production live but Still tier — upgrade lock, no OAuth.
	if (!canUseDiscordActivity) {
		return (
			<MeDiscordLinkStatus
				state="locked"
				{...linkStatusProps}
				footerAction={pricingLink("View plans")}
			/>
		);
	}

	const linkState = resolveDiscordLinkVisualState({
		connected: Boolean(status?.connected),
		guildJoined: Boolean(status?.guildJoined),
		activityEnabled: values.discordActivityEnabled,
	});

	const connectButton = (
		<Button
			type="button"
			className={cn("shrink-0 rounded-full", DETAIL_CANVAS_ON_CARD_HOVER_CLASS)}
			disabled={connecting || !canUseDiscordActivity}
			onClick={() => void handleConnect()}
		>
			<DiscordActionSpinner active={connecting} />
			{connecting ? "Opening Discord…" : "Connect Discord"}
		</Button>
	);

	const disconnectAction = (
		<SettingsConfirmButton
			className="bg-background text-foreground"
			title="Disconnect Discord?"
			description="What you listen to and play on Discord stops showing on your profile. You can connect again any time."
			confirmLabel="Disconnect"
			onConfirm={handleDisconnect}
		>
			Disconnect
		</SettingsConfirmButton>
	);

	return (
		<>
			<MeDiscordLinkStatus
				state={linkState}
				{...linkStatusProps}
				footerAction={status?.connected ? disconnectAction : connectButton}
			/>

			{status?.connected ? (
				<>
					{!status.guildJoined ? (
						<div className="mt-3 flex flex-col gap-3 rounded-2xl bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
							<div className="flex gap-3">
								<CircleWarningGlyph18
									className="mt-0.5 size-5 shrink-0 text-muted-foreground"
									aria-hidden
								/>
								<div className="space-y-1">
									<p className="font-medium text-foreground text-sm">
										Finish Discord setup
									</p>
									<p className="max-w-prose text-muted-foreground text-sm leading-relaxed">
										Couldn&apos;t join the presence guild yet. Retry without
										reconnecting.
									</p>
								</div>
							</div>
							<Button
								type="button"
								variant="secondary"
								className={cn(
									"shrink-0 rounded-full",
									DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
								)}
								disabled={finishingSetup}
								onClick={() => void handleFinishSetup()}
							>
								<DiscordActionSpinner active={finishingSetup} />
								{finishingSetup ? "Retrying…" : "Finish setup"}
							</Button>
						</div>
					) : null}

					<SettingsSwitchRow
						title="Show Discord activity on my profile"
						description="When off, nobody sees it, and Discord stays connected."
						checked={values.discordActivityEnabled}
						onChange={(next) => setValue("discordActivityEnabled", next)}
					/>
				</>
			) : null}
		</>
	);
}
