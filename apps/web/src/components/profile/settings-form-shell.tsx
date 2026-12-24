"use client";

import type { ReactNode } from "react";

import {
	SettingsFormProvider,
	type SettingsProfile,
} from "@/components/profile/settings-form-context";
import "@/components/profile/settings.css";

/** Shared settings state and saving across `/me/settings/*`. */
export function SettingsFormShell({
	profile,
	children,
}: {
	profile: SettingsProfile;
	children: ReactNode;
}) {
	return (
		<SettingsFormProvider profile={profile}>
			<div className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
				{children}
			</div>
		</SettingsFormProvider>
	);
}
