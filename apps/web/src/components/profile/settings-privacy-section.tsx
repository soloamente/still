"use client";

import { useSettingsForm } from "@/components/profile/settings-form-context";
import {
	SettingsChoiceRow,
	SettingsGroup,
	SettingsPage,
	SettingsSwitchRow,
} from "@/components/profile/settings-rows";
import { SettingsSectionLink } from "@/components/profile/settings-surface-context";
import { authClient } from "@/lib/auth-client";

/** Settings → Privacy: who can see the page, the birthday and online status. */
export function SettingsPrivacySection() {
	const { values, setValue } = useSettingsForm();
	const { data: session } = authClient.useSession();
	const emailUnverified = session?.user?.emailVerified === false;

	return (
		<SettingsPage>
			<SettingsGroup title="Your page">
				<SettingsChoiceRow
					id="profile-visibility"
					title="Who can see your profile"
					description={
						emailUnverified
							? "Verify your email before making your profile or posts public."
							: values.isPrivate
								? "Only people you accept see your diary. You stay out of search and Community."
								: "Anyone can find you in search and Community, and see your diary."
					}
					value={values.isPrivate ? "private" : "public"}
					options={[
						{ id: "public", label: "Public" },
						{ id: "private", label: "Private" },
					]}
					onChange={(next) => setValue("isPrivate", next === "private")}
				/>
				<SettingsSwitchRow
					title="Show my birthday"
					description={
						values.birthDate
							? "Visitors see the day and month, never the year."
							: "Add your date of birth in Profile first."
					}
					checked={Boolean(values.birthDate) && values.showBirthDateOnProfile}
					disabled={!values.birthDate}
					onChange={(next) => setValue("showBirthDateOnProfile", next)}
				/>
			</SettingsGroup>

			<SettingsGroup title="Online status">
				<SettingsChoiceRow
					id="presence-visibility"
					title="Who can see when you're online"
					description="Also covers what you're listening to, playing or watching."
					value={values.presenceVisibility === "public" ? "public" : "friends"}
					options={[
						{ id: "friends", label: "Friends" },
						{ id: "public", label: "Everyone" },
					]}
					onChange={(next) => setValue("presenceVisibility", next)}
				/>
			</SettingsGroup>

			<p className="text-pretty px-5 text-muted-foreground text-sm sm:px-6">
				To choose what your apps share, open{" "}
				<SettingsSectionLink
					href="/me/settings/connections"
					className="font-medium text-foreground underline-offset-4 [@media(hover:hover)]:hover:underline"
				>
					Connections
				</SettingsSectionLink>
				.
			</p>
		</SettingsPage>
	);
}
