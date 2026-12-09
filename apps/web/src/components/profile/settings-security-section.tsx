"use client";

import { useCallback, useEffect, useState } from "react";

import { MePasskeys } from "@/components/profile/me-passkeys";
import {
	MeSettingsPanel,
	MeSettingsSection,
} from "@/components/profile/me-settings-layout";
import { MeSteamConnectNotice } from "@/components/profile/me-steam-connect-notice";
import { DevicesPanel } from "@/components/profile/security/devices-panel";
import { SignInMethodsPanel } from "@/components/profile/security/sign-in-methods-panel";
import { SettingsSectionPage } from "@/components/profile/settings-section-panels";
import { authClient } from "@/lib/auth-client";
import {
	fetchMeSecurity,
	type MeSecurityResponse,
} from "@/lib/me-security-api";
import {
	SOCIAL_PROVIDER_IDS,
	type SocialProviderId,
} from "@/lib/social-sign-in";

function isProviderId(value: string | null): value is SocialProviderId {
	return (
		value !== null && (SOCIAL_PROVIDER_IDS as readonly string[]).includes(value)
	);
}

/** Reads `?linked=<id>` once, then removes it so a refresh doesn't replay the animation. */
function useJustLinkedProvider(): SocialProviderId | null {
	const [linked, setLinked] = useState<SocialProviderId | null>(null);
	useEffect(() => {
		const url = new URL(window.location.href);
		const value = url.searchParams.get("linked");
		if (!isProviderId(value)) return;
		setLinked(value);
		url.searchParams.delete("linked");
		window.history.replaceState(window.history.state, "", url);
	}, []);
	return linked;
}

function SecurityLoading({
	failed,
	onRetry,
}: {
	failed: boolean;
	onRetry: () => Promise<void>;
}) {
	if (failed) {
		return (
			<div className="flex items-center justify-between gap-3 text-muted-foreground text-sm">
				<span>Couldn't load this right now.</span>
				<button
					className="font-medium text-foreground underline-offset-4 [@media(hover:hover)]:hover:underline"
					onClick={() => void onRetry()}
					type="button"
				>
					Try again
				</button>
			</div>
		);
	}
	return (
		<div
			aria-hidden
			className="h-28 animate-pulse rounded-[1.25rem] bg-background motion-reduce:animate-none"
		/>
	);
}

/** Settings → Security: sign-in methods, passkeys, devices. */
export function SettingsSecuritySection() {
	const { data: sessionData } = authClient.useSession();
	const [security, setSecurity] = useState<MeSecurityResponse | null>(null);
	const [failed, setFailed] = useState(false);
	const justLinked = useJustLinkedProvider();

	const load = useCallback(async () => {
		const next = await fetchMeSecurity();
		setFailed(next === null);
		if (next) setSecurity(next);
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	return (
		<SettingsSectionPage fillFirst={false}>
			<MeSteamConnectNotice />
			<MeSettingsSection
				className="flex-none"
				description="Ways you can get into Sense. Keep at least one."
				title="Sign-in methods"
			>
				<MeSettingsPanel className="flex-none">
					{security ? (
						<SignInMethodsPanel
							celebrate={justLinked}
							email={sessionData?.user.email ?? ""}
							methods={security.methods}
							onChanged={load}
						/>
					) : (
						<SecurityLoading failed={failed} onRetry={load} />
					)}
				</MeSettingsPanel>
			</MeSettingsSection>

			<MeSettingsSection
				className="flex-none"
				description="Sign in without a password, using your device."
				title="Passkeys"
			>
				<MeSettingsPanel className="flex-none">
					<MePasskeys />
				</MeSettingsPanel>
			</MeSettingsSection>

			<MeSettingsSection
				className="flex-none"
				description="Where you're signed in right now."
				title="Devices"
			>
				<MeSettingsPanel className="flex-none">
					{security ? (
						<DevicesPanel
							devices={security.devices}
							onDevicesChange={(devices) =>
								setSecurity((prev) => (prev ? { ...prev, devices } : prev))
							}
						/>
					) : (
						<SecurityLoading failed={failed} onRetry={load} />
					)}
				</MeSettingsPanel>
			</MeSettingsSection>
		</SettingsSectionPage>
	);
}
