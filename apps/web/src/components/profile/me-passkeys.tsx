"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import { KeyRound, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import {
	addPasskeyErrorMessage,
	defaultPasskeyName,
	isPasskeyCancelled,
	isPasskeySupported,
} from "@/lib/passkey-support";

const ADDED_DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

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

const SECONDARY_PILL_CLASS = cn(
	"shrink-0 rounded-full",
	DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
);

/**
 * Settings → Profile **Passkeys**: list, add, and remove (inline confirm).
 * Buttons are `type="button"` — Settings wraps the page in one `<form>`.
 */
export function MePasskeys() {
	const { data, isPending, error } = authClient.useListPasskeys();
	// null until checked after mount (WebAuthn is browser-only).
	const [canAdd, setCanAdd] = useState<boolean | null>(null);
	const [isAdding, setIsAdding] = useState(false);
	const [confirmingId, setConfirmingId] = useState<string | null>(null);
	const [removingId, setRemovingId] = useState<string | null>(null);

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

	const removePasskey = async (id: string) => {
		setRemovingId(id);
		const { error: removeError } = await authClient.passkey.deletePasskey({
			id,
		});
		setRemovingId(null);
		setConfirmingId(null);
		if (removeError) {
			toast.error("We couldn't remove that passkey. Try again.");
			return;
		}
		toast.success("Passkey removed");
	};

	let listContent: React.ReactNode;
	if (isPending) {
		listContent = (
			<p className="text-muted-foreground text-sm">Loading passkeys…</p>
		);
	} else if (error) {
		listContent = (
			<p className="text-muted-foreground text-sm" role="alert">
				We couldn't load your passkeys. Refresh to try again.
			</p>
		);
	} else if (passkeys.length === 0) {
		listContent = (
			<p className="max-w-prose text-muted-foreground text-sm leading-relaxed">
				Sign in with your fingerprint, face, or device PIN instead of a
				password. Your passkey stays on your device.
			</p>
		);
	} else {
		listContent = (
			<ul aria-label="Your passkeys" className="space-y-2">
				{passkeys.map((passkey) => {
					const label = passkey.name || "Passkey";
					const added = formatAdded(passkey.createdAt);
					const isConfirming = confirmingId === passkey.id;
					const isRemoving = removingId === passkey.id;
					return (
						<li
							className="flex flex-col gap-3 rounded-2xl bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
							key={passkey.id}
						>
							<div className="flex min-w-0 items-center gap-3">
								<KeyRound
									aria-hidden
									className="size-5 shrink-0 text-muted-foreground"
								/>
								<div className="min-w-0">
									<p className="truncate font-medium text-foreground text-sm">
										{label}
									</p>
									{added ? (
										<p className="text-muted-foreground text-xs">
											Added {added}
										</p>
									) : null}
								</div>
							</div>
							{isConfirming ? (
								<div className="flex flex-wrap items-center gap-2">
									<span className="text-muted-foreground text-sm">
										Remove this passkey?
									</span>
									<Button
										aria-label={`Remove ${label} passkey`}
										className="rounded-full border-transparent"
										disabled={isRemoving}
										onClick={() => void removePasskey(passkey.id)}
										type="button"
										variant="destructive"
									>
										{isRemoving ? "Removing…" : "Remove"}
									</Button>
									<Button
										className={SECONDARY_PILL_CLASS}
										disabled={isRemoving}
										onClick={() => setConfirmingId(null)}
										type="button"
										variant="secondary"
									>
										Cancel
									</Button>
								</div>
							) : (
								<Button
									aria-label={`Remove ${label} passkey`}
									className={SECONDARY_PILL_CLASS}
									onClick={() => setConfirmingId(passkey.id)}
									type="button"
									variant="secondary"
								>
									Remove
								</Button>
							)}
						</li>
					);
				})}
			</ul>
		);
	}

	return (
		<div className="space-y-4">
			{listContent}
			{canAdd === true ? (
				<Button
					className={SECONDARY_PILL_CLASS}
					disabled={isAdding}
					onClick={() => void addPasskey()}
					type="button"
				>
					{isAdding ? (
						<Loader2 aria-hidden className="mr-2 size-4 animate-spin" />
					) : null}
					{isAdding ? "Waiting for your device…" : "Add passkey"}
				</Button>
			) : canAdd === false ? (
				<p className="text-muted-foreground text-sm">
					This browser can't create passkeys. Try another browser or device.
				</p>
			) : null}
		</div>
	);
}
