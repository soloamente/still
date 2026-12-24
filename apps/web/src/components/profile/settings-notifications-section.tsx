"use client";

import { useSettingsForm } from "@/components/profile/settings-form-context";
import {
	SettingsGroup,
	SettingsPage,
	SettingsSwitchRow,
} from "@/components/profile/settings-rows";
import { notificationSettingsSections } from "@/lib/notification-preferences";

/** Settings → Notifications: one switch per kind, grouped. */
export function SettingsNotificationsSection() {
	const { values, setValue } = useSettingsForm();

	return (
		<SettingsPage>
			{notificationSettingsSections().map((section) => (
				<SettingsGroup
					key={section.group}
					title={section.title}
					description={section.description}
				>
					{section.entries.map((entry) => (
						<SettingsSwitchRow
							key={entry.id}
							title={entry.label}
							description={entry.description}
							checked={values.notificationPrefs[entry.id]}
							onChange={(next) =>
								setValue("notificationPrefs", {
									...values.notificationPrefs,
									[entry.id]: next,
								})
							}
						/>
					))}
				</SettingsGroup>
			))}
		</SettingsPage>
	);
}
