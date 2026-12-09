"use client";

import { MePasskeys } from "@/components/profile/me-passkeys";
import {
	MeSettingsPanel,
	MeSettingsSection,
} from "@/components/profile/me-settings-layout";
import { SettingsSectionPage } from "@/components/profile/settings-section-panels";

export function SettingsSecuritySection() {
	return (
		<SettingsSectionPage fillFirst={false}>
			<MeSettingsSection
				className="flex-none"
				description="Sign in without a password, using your device."
				title="Passkeys"
			>
				<MeSettingsPanel className="flex-none">
					<MePasskeys />
				</MeSettingsPanel>
			</MeSettingsSection>
		</SettingsSectionPage>
	);
}
