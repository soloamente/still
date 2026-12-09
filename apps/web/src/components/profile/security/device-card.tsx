"use client";

import {
	AlertDialog,
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { useReducedMotion } from "motion/react";

import { DeviceArt } from "@/components/profile/security/device-art";
import type { SecurityDevice } from "@/lib/me-security-api";
import { formatRelativeTime } from "@/lib/relative-time";

const COUNTRY_NAMES = new Intl.DisplayNames(["en"], { type: "region" });

const PILL_CLASS =
	"inline-flex h-9 cursor-pointer items-center justify-center rounded-full px-4 font-medium text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-foreground/35 data-pending:opacity-70 aria-disabled:cursor-not-allowed aria-disabled:opacity-45";

export const DESTRUCTIVE_PILL_CLASS = `${PILL_CLASS} bg-background text-destructive [@media(hover:hover)]:hover:bg-destructive/10`;
export const SECONDARY_PILL_CLASS = `${PILL_CLASS} bg-background text-foreground [@media(hover:hover)]:hover:bg-background/70`;

export const DIALOG_BACKDROP_CLASS =
	"fixed inset-0 z-[249] bg-black/60 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none";
export const DIALOG_CONTENT_CLASS =
	"fixed top-1/2 left-1/2 z-[250] w-[min(92vw,28rem)] -translate-x-1/2 -translate-y-1/2 rounded-[2rem] bg-card p-6 text-foreground transition-[opacity,scale] duration-200 data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0 motion-reduce:transition-none";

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
		<div className="flex h-full flex-col rounded-[1.25rem] bg-background p-4">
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
				<AlertDialog>
					<AlertDialogTrigger
						aria-label={`Sign out of ${device.label}, ${when}${place ? `, ${place}` : ""}`}
						className={`${DESTRUCTIVE_PILL_CLASS} mt-3 self-start`}
						type="button"
					>
						Sign out
					</AlertDialogTrigger>
					<AlertDialogBackdrop className={DIALOG_BACKDROP_CLASS} />
					<AlertDialogContent className={DIALOG_CONTENT_CLASS}>
						<AlertDialogTitle className="font-semibold text-lg">
							Sign out of {device.label}?
						</AlertDialogTitle>
						<AlertDialogDescription className="mt-2 text-muted-foreground text-sm">
							It can take up to 5 minutes to sign out everywhere.
						</AlertDialogDescription>
						<div className="mt-6 flex justify-end gap-2">
							<AlertDialogClose className={SECONDARY_PILL_CLASS}>
								Cancel
							</AlertDialogClose>
							<AlertDialogClose
								action={() => onSignOut(device)}
								className={DESTRUCTIVE_PILL_CLASS}
								value="confirm"
							>
								Sign out
							</AlertDialogClose>
						</div>
					</AlertDialogContent>
				</AlertDialog>
			)}
		</div>
	);
}
