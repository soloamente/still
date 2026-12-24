import { type ReactNode, Suspense } from "react";

import { SettingsLoader } from "@/components/profile/settings-loader";
import { SettingsLoading } from "@/components/profile/settings-loading";
import { SettingsSurface } from "@/components/profile/settings-surface";

/** Settings opened from inside the app, over the page the patron is on. */
export default function SettingsOverPageLayout({
	children,
}: {
	children: ReactNode;
}) {
	return (
		<>
			<SettingsSurface>
				<Suspense fallback={<SettingsLoading />}>
					<SettingsLoader />
				</Suspense>
			</SettingsSurface>
			{children}
		</>
	);
}
