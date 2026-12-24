"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { DeviceCard } from "@/components/profile/security/device-card";
import { SettingsConfirmButton } from "@/components/profile/settings-confirm";
import {
	type SecurityDevice,
	signOutDevice,
	signOutOtherDevices,
} from "@/lib/me-security-api";
import { toast } from "@/lib/toast";

const SIGN_OUT_EXIT = { opacity: 0, scale: 0.85, y: 6, filter: "blur(6px)" };
const EASE_OUT = [0.32, 0.72, 0, 1] as const;

type DevicesPanelProps = {
	devices: SecurityDevice[];
	onDevicesChange: (next: SecurityDevice[]) => void;
};

function otherDevicesLabel(count: number): string {
	return count === 1 ? "1 other device" : `${count} other devices`;
}

/** Signed-in devices grid; signed-out cards blur and shrink away. */
export function DevicesPanel({ devices, onDevicesChange }: DevicesPanelProps) {
	const reduceMotion = useReducedMotion();
	const others = devices.filter((d) => !d.current);

	// Throwing keeps the confirm dialog open so the patron can retry.
	const handleSignOut = async (device: SecurityDevice) => {
		const result = await signOutDevice(device.id);
		if (!result.ok) {
			toast.error(result.message);
			throw new Error(result.message);
		}
		onDevicesChange(devices.filter((d) => d.id !== device.id));
	};

	const handleSignOutOthers = async () => {
		const result = await signOutOtherDevices();
		if (!result.ok) {
			toast.error(result.message);
			throw new Error(result.message);
		}
		onDevicesChange(devices.filter((d) => d.current));
		toast.success("Signed out of your other devices");
	};

	return (
		<div className="flex flex-col gap-3">
			<ul className="grid gap-3 sm:grid-cols-2">
				<AnimatePresence initial={false} mode="popLayout">
					{devices.map((device, index) => (
						<motion.li
							exit={reduceMotion ? { opacity: 0 } : SIGN_OUT_EXIT}
							key={device.id}
							layout={!reduceMotion}
							transition={{ duration: reduceMotion ? 0 : 0.28, ease: EASE_OUT }}
						>
							<DeviceCard
								device={device}
								index={index}
								onSignOut={handleSignOut}
							/>
						</motion.li>
					))}
				</AnimatePresence>
			</ul>

			{others.length > 0 ? (
				<SettingsConfirmButton
					className="self-end max-sm:self-stretch"
					confirmLabel="Sign out all"
					description="You'll stay signed in here. It can take up to 5 minutes to sign out everywhere."
					onConfirm={handleSignOutOthers}
					title={`Sign out of ${otherDevicesLabel(others.length)}?`}
				>
					Sign out all other devices
				</SettingsConfirmButton>
			) : null}
		</div>
	);
}
