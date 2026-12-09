"use client";

import {
	AlertDialog,
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import { useState } from "react";
import { toast } from "sonner";

import {
	DESTRUCTIVE_PILL_CLASS,
	DIALOG_BACKDROP_CLASS,
	DIALOG_CONTENT_CLASS,
	SECONDARY_PILL_CLASS,
} from "@/components/profile/security/device-card";
import { SignInMethodTile } from "@/components/profile/security/sign-in-method-tile";
import { authClient } from "@/lib/auth-client";
import {
	disconnectSteam,
	type MeSecurityResponse,
	type SecurityActionResult,
	steamConnectHref,
} from "@/lib/me-security-api";
import {
	type SocialProviderId,
	socialProviderLabel,
} from "@/lib/social-sign-in";

const SECURITY_PATH = "/me/settings/security";
const LIST_FORMAT = new Intl.ListFormat("en");

type SignInMethodsPanelProps = {
	methods: MeSecurityResponse["methods"];
	email: string;
	celebrate: SocialProviderId | null;
	/** Re-fetch after a change (unlinking changes `canRemove` on the others). */
	onChanged: () => Promise<void>;
};

async function disconnectProvider(
	id: SocialProviderId,
): Promise<SecurityActionResult> {
	if (id === "steam") return disconnectSteam();
	const { error } = await authClient.unlinkAccount({ providerId: id });
	if (!error) return { ok: true };
	return {
		ok: false,
		message: error.message ?? `Couldn't disconnect ${socialProviderLabel(id)}.`,
	};
}

function passwordStatus(methods: SignInMethodsPanelProps["methods"]): string {
	if (methods.hasPassword) return "Set";
	const linked = methods.providers
		.filter((p) => p.linkedAt)
		.map((p) => socialProviderLabel(p.id));
	return linked.length > 0
		? `Not set — you sign in with ${LIST_FORMAT.format(linked)}`
		: "Not set";
}

export function SignInMethodsPanel({
	methods,
	email,
	celebrate,
	onChanged,
}: SignInMethodsPanelProps) {
	const [confirming, setConfirming] = useState<SocialProviderId | null>(null);
	const confirmingLabel = confirming ? socialProviderLabel(confirming) : "";

	const handleConnect = async (id: SocialProviderId) => {
		if (id === "steam") {
			window.location.assign(steamConnectHref());
			return;
		}
		const origin = window.location.origin;
		const { error } = await authClient.linkSocial({
			provider: id,
			callbackURL: `${origin}${SECURITY_PATH}?linked=${id}`,
			errorCallbackURL: `${origin}${SECURITY_PATH}`,
		});
		if (error)
			toast.error(`Couldn't connect ${socialProviderLabel(id)}. Try again.`);
	};

	const handleDisconnect = async () => {
		if (!confirming) return;
		const result = await disconnectProvider(confirming);
		if (!result.ok) {
			toast.error(result.message);
			throw new Error(result.message);
		}
		toast.success(`${socialProviderLabel(confirming)} disconnected`);
		await onChanged();
	};

	const sendPasswordEmail = async () => {
		const { error } = await authClient.requestPasswordReset({
			email,
			redirectTo: "/reset-password",
		});
		if (error) {
			toast.error("Couldn't send the email. Try again.");
			return;
		}
		toast.success(
			methods.hasPassword
				? "Check your email for a link to change your password."
				: "Check your email for a link to set your password.",
		);
	};

	return (
		<div className="flex flex-col gap-3">
			<ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
				{methods.providers.map((tile) => (
					<li key={tile.id}>
						<SignInMethodTile
							celebrate={celebrate === tile.id}
							onConnect={handleConnect}
							onDisconnect={setConfirming}
							tile={tile}
						/>
					</li>
				))}
			</ul>

			<div className="flex items-center gap-3 rounded-[1.25rem] bg-background px-4 py-3">
				<div className="min-w-0 flex-1">
					<p className="font-semibold text-sm">Password</p>
					<p className="truncate text-muted-foreground text-xs">
						{passwordStatus(methods)}
					</p>
				</div>
				<Button
					className={SECONDARY_PILL_CLASS}
					disabled={!email}
					onClick={sendPasswordEmail}
					pendingAnnouncement="Sending email"
				>
					{methods.hasPassword ? "Change password" : "Set a password"}
				</Button>
			</div>

			<AlertDialog
				onOpenChange={(open) => {
					if (!open) setConfirming(null);
				}}
				open={confirming !== null}
			>
				<AlertDialogBackdrop className={DIALOG_BACKDROP_CLASS} />
				<AlertDialogContent className={DIALOG_CONTENT_CLASS}>
					<AlertDialogTitle className="font-semibold text-lg">
						Disconnect {confirmingLabel}?
					</AlertDialogTitle>
					<AlertDialogDescription className="mt-2 text-muted-foreground text-sm">
						{confirming === "steam"
							? "You won't be able to sign in with Steam, and game sync stops. Games already in your diary stay."
							: `You won't be able to sign in with ${confirmingLabel} anymore.`}
					</AlertDialogDescription>
					<div className="mt-6 flex justify-end gap-2">
						<AlertDialogClose className={SECONDARY_PILL_CLASS}>
							Cancel
						</AlertDialogClose>
						<AlertDialogClose
							action={handleDisconnect}
							className={DESTRUCTIVE_PILL_CLASS}
							value="confirm"
						>
							Disconnect
						</AlertDialogClose>
					</div>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
