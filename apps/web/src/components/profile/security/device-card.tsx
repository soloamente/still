"use client";

import { useReducedMotion } from "motion/react";

import { DeviceArt } from "@/components/profile/security/device-art";
import { SettingsConfirmButton } from "@/components/profile/settings-confirm";
import type { SecurityDevice } from "@/lib/me-security-api";
import { formatRelativeTime } from "@/lib/relative-time";

const COUNTRY_NAMES = new Intl.DisplayNames(["en"], { type: "region" });

/** "Milan, Italy", "Italy", "Milan" or null. */
export function devicePlace(
	device: Pick<SecurityDevice, "city" | "country">,
): string | null {
	const country = device.country
		? (COUNTRY_NAMES.of(device.country) ?? device.country)
		: null;
	if (device.city && country) return `${device.city}, ${country}`;
	return device.city ?? country;
}

function LiveDot() {
	const reduceMotion = useReducedMotion();
	return (
		<span aria-hidden className="relative flex size-2 shrink-0">
			{reduceMotion ? null : (
				<span className="absolute inline-flex size-full animate-ping rounded-full bg-green-500/60" />
			)}
			<span className="relative inline-flex size-2 rounded-full bg-green-500" />
		</span>
	);
}

type DeviceCardProps = {
	device: SecurityDevice;
	index: number;
	/** Resolves once the server signed the device out; throws to keep the dialog open. */
	onSignOut: (device: SecurityDevice) => Promise<void>;
};

/** One signed-in device: drawing, name, live dot or last active, place, sign out. */
export function DeviceCard({ device, index, onSignOut }: DeviceCardProps) {
	const place = devicePlace(device);
	const when = device.current
		? "This device"
		: formatRelativeTime(device.lastActiveAt);

	return (
		<div className="flex h-full flex-col rounded-[1.25rem] bg-card p-4">
			<div className="flex h-20 items-end justify-center">
				<DeviceArt delay={index * 0.6} kind={device.kind} />
			</div>
			<p className="mt-3 truncate font-semibold text-base">{device.label}</p>
			<p className="mt-0.5 flex items-center gap-2 text-muted-foreground text-sm">
				{device.current ? <LiveDot /> : null}
				<span className="truncate">
					{when}
					{place ? ` · ${place}` : ""}
				</span>
			</p>
			{device.current ? null : (
				<SettingsConfirmButton
					aria-label={`Sign out of ${device.label}, ${when}${place ? `, ${place}` : ""}`}
					className="mt-3 self-start bg-background"
					confirmLabel="Sign out"
					description="It can take up to 5 minutes to sign out everywhere."
					onConfirm={() => onSignOut(device)}
					title={`Sign out of ${device.label}?`}
				>
					Sign out
				</SettingsConfirmButton>
			)}
		</div>
	);
}
