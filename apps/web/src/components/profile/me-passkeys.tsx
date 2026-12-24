"use client";

import { KeyGlyph18 } from "@still/ui/icons/nucleo-ui/KeyGlyph18";
import { Loader4Glyph18 } from "@still/ui/icons/nucleo-ui/Loader4Glyph18";
import { useEffect, useState } from "react";

import { SettingsConfirmButton } from "@/components/profile/settings-confirm";
import {
	SETTINGS_PILL_CLASS,
	SettingsRow,
} from "@/components/profile/settings-rows";
import { authClient } from "@/lib/auth-client";
import {
	addPasskeyErrorMessage,
	defaultPasskeyName,
	isPasskeyCancelled,
	isPasskeySupported,
} from "@/lib/passkey-support";
import { toast } from "@/lib/toast";

const ADDED_DATE = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

function formatAdded(value: Date | string | undefined): string | null {
	if (!value) return null;
	const date = value instanceof Date ? value : new Date(value);
	return Number.isNaN(date.getTime()) ? null : ADDED_DATE.format(date);
}

type PasskeyRow = {
	id: string;
	name?: string | null;
	createdAt?: Date | string;
};

/** Settings → Security passkeys: list, add, and remove behind a confirm. */
export function MePasskeys() {
	const { data, isPending, error } = authClient.useListPasskeys();
	// null until checked after mount (WebAuthn is browser-only).
	const [canAdd, setCanAdd] = useState<boolean | null>(null);
	const [isAdding, setIsAdding] = useState(false);

	useEffect(() => {
		setCanAdd(isPasskeySupported(window));
	}, []);

	const passkeys = (data ?? []) as PasskeyRow[];

	const addPasskey = async () => {
		setIsAdding(true);
		const result = await authClient.passkey.addPasskey({
			name: defaultPasskeyName(navigator.userAgent),
		});
		setIsAdding(false);
		if (!result.error) {
			toast.success("Passkey added");
			return;
		}
		const addError = result.error as { code?: string };
		if (!isPasskeyCancelled(addError)) {
			toast.error(addPasskeyErrorMessage(addError));
		}
	};

	// Throwing keeps the confirm open so the patron can try again.
	const removePasskey = async (id: string) => {
		const { error: removeError } = await authClient.passkey.deletePasskey({
			id,
		});
		if (removeError) {
			toast.error("Couldn't remove that passkey. Try again.");
			throw new Error("Passkey removal failed");
		}
		toast.success("Passkey removed");
	};

	const addDescription =
		canAdd === false
			? "This browser can't create passkeys. Try another browser or device."
			: isPending
				? "Loading passkeys…"
				: error
					? "Couldn't load your passkeys. Refresh to try again."
					: passkeys.length === 0
						? "None yet."
						: "Add one for each device you use.";

	return (
		<>
			{passkeys.map((passkey) => {
				const label = passkey.name || "Passkey";
				const added = formatAdded(passkey.createdAt);
				return (
					<SettingsRow
						description={added ? `Added ${added}` : null}
						key={passkey.id}
						leading={
							<KeyGlyph18
								aria-hidden
								className="size-5 shrink-0 text-muted-foreground"
							/>
						}
						title={label}
					>
						<SettingsConfirmButton
							aria-label={`Remove ${label} passkey`}
							confirmLabel="Remove"
							description="You won't be able to sign in with it anymore. Your device may keep its own copy."
							onConfirm={() => removePasskey(passkey.id)}
							title={`Remove ${label}?`}
						>
							Remove
						</SettingsConfirmButton>
					</SettingsRow>
				);
			})}
			<SettingsRow description={addDescription} stacked title="Add a passkey">
				{canAdd ? (
					<button
						className={SETTINGS_PILL_CLASS}
						disabled={isAdding}
						onClick={() => void addPasskey()}
						type="button"
					>
						{isAdding ? (
							<Loader4Glyph18 aria-hidden className="size-4 animate-spin" />
						) : null}
						{isAdding ? "Waiting for your device…" : "Add passkey"}
					</button>
				) : null}
			</SettingsRow>
		</>
	);
}
