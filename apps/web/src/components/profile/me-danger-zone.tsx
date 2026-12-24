"use client";

import { Button } from "@still/ui/components/button";
import { useState } from "react";

import { MeClearLibraryDialog } from "@/components/profile/me-clear-library-dialog";
import { MeDeleteAccountDialog } from "@/components/profile/me-delete-account-dialog";
import { SettingsGroup, SettingsRow } from "@/components/profile/settings-rows";

type OpenDialog = "clear" | "delete" | null;

/** Data settings danger zone — clear library + delete account. */
export function MeDangerZone() {
	const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
	const [clearedAt, setClearedAt] = useState<Date | null>(null);
	const [deletionEmailSent, setDeletionEmailSent] = useState(false);

	return (
		<SettingsGroup title="Danger zone">
			<SettingsRow
				title="Clear library data"
				description={
					clearedAt ? (
						<span className="text-foreground" role="status">
							Library cleared.
						</span>
					) : (
						"Removes your diary, ratings, watchlist, TV progress, streaks and badges. Reviews, lists and followers stay."
					)
				}
				stacked
			>
				<Button
					type="button"
					variant="destructive"
					size="pill"
					className="border-transparent"
					onClick={() => setOpenDialog("clear")}
				>
					Clear library
				</Button>
			</SettingsRow>
			<SettingsRow
				title="Delete account"
				description={
					deletionEmailSent ? (
						<span className="text-foreground" role="status">
							Check your inbox. The deletion link expires in 24 hours.
						</span>
					) : (
						"Deletes your account and everything in it, once you open the link we email you."
					)
				}
				stacked
			>
				<Button
					type="button"
					variant="destructive"
					size="pill"
					className="border-transparent"
					onClick={() => setOpenDialog("delete")}
				>
					Delete account
				</Button>
			</SettingsRow>

			<MeClearLibraryDialog
				open={openDialog === "clear"}
				onClose={() => setOpenDialog(null)}
				onCleared={() => setClearedAt(new Date())}
				onExportFirst={() => {
					setOpenDialog(null);
					document
						.getElementById("me-data-export-panel")
						?.scrollIntoView({ behavior: "smooth", block: "center" });
				}}
			/>
			<MeDeleteAccountDialog
				open={openDialog === "delete"}
				onClose={() => setOpenDialog(null)}
				onEmailSent={() => setDeletionEmailSent(true)}
			/>
		</SettingsGroup>
	);
}
