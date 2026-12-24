"use client";

import { Input } from "@still/ui/components/input";
import { cn } from "@still/ui/lib/utils";
import { type FormEvent, useEffect, useState } from "react";

import { ProviderMark } from "@/components/music/music-marks";
import { SettingsConfirmButton } from "@/components/profile/settings-confirm";
import {
	SETTINGS_PILL_CLASS,
	SETTINGS_PRIMARY_PILL_CLASS,
	SettingsRow,
	SettingsSwitchRow,
} from "@/components/profile/settings-rows";
import { SyncButton } from "@/components/ui/sync-button";
import {
	ciderErrorCopy,
	connectCider,
	forgetCider,
	syncCider,
	useHasCider,
} from "@/lib/music/cider";
import {
	announceMusicChange,
	MusicRequestError,
	musicRequest,
	useMusicResource,
} from "@/lib/music/music-client";
import {
	type MusicConnection,
	type MusicProvider,
	PROVIDER_NAMES,
} from "@/lib/music/music-types";
import { authorizeAppleMusic } from "@/lib/music/musickit";
import { stillApiOrigin } from "@/lib/still-api-origin";
import { toast } from "@/lib/toast";

const DESCRIPTIONS: Record<MusicProvider, string> = {
	spotify: "Saved albums, recent plays and what you're listening to.",
	apple: "Library albums and recent plays.",
	lastfm: "Top albums, scrobbles and what you're listening to.",
	listenbrainz: "Top albums, listens and what you're listening to.",
	cider:
		"Library albums and songs, favorites, recent plays and what you're listening to.",
};

/** What a service's sign-in page sent back, once. */
function useConnectNotice() {
	useEffect(() => {
		const url = new URL(window.location.href);
		const connected = url.searchParams.get("music");
		const error = url.searchParams.get("musicError");
		if (!connected && !error) return;
		const service =
			PROVIDER_NAMES[
				(connected ?? url.searchParams.get("service")) as MusicProvider
			] ?? "the service";
		if (connected) toast.success(`${service} connected`);
		else if (error === "expired") {
			toast.error(`The ${service} sign-in took too long. Connect again.`);
		} else if (error === "not-allowed") {
			toast.error(
				`${service} doesn't allow this account yet. Ask us to add you.`,
			);
		} else if (error === "needs-premium") {
			toast.error(
				`${service} needs a Premium plan on the account that owns this app.`,
			);
		} else if (error !== "cancelled") {
			toast.error(`Couldn't connect ${service}. Try again.`);
		}
		for (const key of ["music", "musicError", "service"]) {
			url.searchParams.delete(key);
		}
		window.history.replaceState(window.history.state, "", url.toString());
	}, []);
}

function ListenBrainzForm({ onConnected }: { onConnected: () => void }) {
	const [token, setToken] = useState("");
	const [isBusy, setIsBusy] = useState(false);

	async function connect(event: FormEvent) {
		event.preventDefault();
		setIsBusy(true);
		try {
			await musicRequest("connect/listenbrainz", {
				method: "POST",
				body: { token: token.trim() },
			});
			toast.success("ListenBrainz connected");
			onConnected();
		} catch (error) {
			toast.error(
				error instanceof MusicRequestError && error.status < 500
					? "ListenBrainz didn't accept that token. Copy it again."
					: "Couldn't connect ListenBrainz. Try again.",
			);
		} finally {
			setIsBusy(false);
		}
	}

	return (
		<form onSubmit={connect} className="flex flex-col gap-2 pb-4">
			<label
				htmlFor="listenbrainz-token"
				className="text-muted-foreground text-sm"
			>
				Paste the user token from your{" "}
				<a
					href="https://listenbrainz.org/settings/"
					target="_blank"
					rel="noreferrer"
					className="rounded-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground"
				>
					ListenBrainz settings
				</a>
			</label>
			<div className="flex gap-2">
				<Input
					id="listenbrainz-token"
					type="password"
					autoComplete="off"
					value={token}
					onChange={(event) => setToken(event.target.value)}
					className="h-10 flex-1 rounded-full border-transparent bg-card px-4"
				/>
				<button
					type="submit"
					disabled={isBusy || !token.trim()}
					className={cn(SETTINGS_PRIMARY_PILL_CLASS, "min-w-24")}
				>
					Connect
				</button>
			</div>
		</form>
	);
}

function describe(
	connection: MusicConnection,
	isWorking: boolean,
): string | null {
	if (connection.provider === "cider" && connection.isConnected) {
		return isWorking
			? "On this computer, while Cider is open."
			: "Connect again on this computer to keep syncing.";
	}
	if (!connection.isAvailable) return "Coming later";
	if (connection.needsReconnect) {
		return "Your sign-in ran out. Connect again to keep syncing.";
	}
	return connection.isConnected
		? connection.accountName
		: DESCRIPTIONS[connection.provider];
}

function ConnectionRow({
	connection,
	reload,
}: {
	connection: MusicConnection;
	reload: () => void;
}) {
	const { provider } = connection;
	const name = PROVIDER_NAMES[provider];
	const hasCider = useHasCider();
	const isWorking =
		connection.isConnected &&
		!connection.needsReconnect &&
		(provider !== "cider" || hasCider);
	const [isSyncing, setIsSyncing] = useState(false);
	const [isConnecting, setIsConnecting] = useState(false);
	const [isFormOpen, setIsFormOpen] = useState(false);
	const [listening, setListening] = useState<boolean | null>(null);

	async function connect() {
		if (provider === "listenbrainz") return setIsFormOpen((open) => !open);
		if (provider === "cider") {
			setIsConnecting(true);
			try {
				const hasSongs = await connectCider();
				if (hasSongs) toast.success("Cider connected");
				else toast.failed("Couldn't read your songs from Cider", sync);
				reload();
			} catch (error) {
				const message = ciderErrorCopy(error);
				if (message) toast.failed(message, connect);
			} finally {
				setIsConnecting(false);
			}
			return;
		}
		if (provider !== "apple") {
			window.location.assign(
				`${stillApiOrigin()}/api/music/connect/${provider}`,
			);
			return;
		}
		setIsConnecting(true);
		try {
			const userToken = await authorizeAppleMusic();
			await musicRequest("connect/apple", {
				method: "POST",
				body: { userToken },
			});
			toast.success(`${name} connected`);
			reload();
		} catch {
			toast.failed(`Couldn't connect ${name}`, connect);
		} finally {
			setIsConnecting(false);
		}
	}

	async function sync() {
		setIsSyncing(true);
		try {
			if (provider === "cider") {
				if (!(await syncCider())) {
					toast.failed("Couldn't read your songs from Cider", sync);
				}
			} else
				await musicRequest(`connections/${provider}/sync`, { method: "POST" });
		} catch {
			toast.failed(`Couldn't sync ${name}`, sync);
		} finally {
			setIsSyncing(false);
			reload();
		}
	}

	async function changeListening(next: boolean) {
		setListening(next);
		try {
			await musicRequest(`connections/${provider}`, {
				method: "PATCH",
				body: { showListening: next },
			});
			reload();
		} catch {
			setListening(!next);
			toast.failed("Couldn't save that setting", () => changeListening(next));
		}
	}

	async function disconnect() {
		try {
			await musicRequest(`connections/${provider}`, { method: "DELETE" });
			if (provider === "cider") forgetCider();
			reload();
		} catch {
			toast.failed(`Couldn't disconnect ${name}`, disconnect);
		}
	}

	return (
		<div>
			<SettingsRow
				title={name}
				description={describe(connection, isWorking)}
				leading={<ProviderMark provider={provider} className="size-6" />}
			>
				<div className="flex flex-wrap items-center justify-end gap-2">
					{isWorking ? (
						<SyncButton
							className={cn(SETTINGS_PILL_CLASS, "aria-disabled:opacity-100")}
							busy={isSyncing}
							syncedAt={connection.lastSyncedAt}
							label="Sync now"
							busyLabel="Syncing"
							doneLabel="Synced"
							onClick={() => void sync()}
						/>
					) : connection.isAvailable ? (
						<button
							type="button"
							disabled={isConnecting}
							aria-label={`Connect ${name}`}
							aria-expanded={
								provider === "listenbrainz" ? isFormOpen : undefined
							}
							onClick={() => void connect()}
							className={cn(SETTINGS_PILL_CLASS, "min-w-32")}
						>
							{isConnecting && provider === "cider"
								? "Allow in Cider"
								: connection.isConnected
									? "Connect again"
									: "Connect"}
						</button>
					) : null}
					{connection.isConnected ? (
						<SettingsConfirmButton
							aria-label={`Disconnect ${name}`}
							title={`Disconnect ${name}?`}
							description="Its synced albums and plays leave your diary. What you logged stays."
							confirmLabel="Disconnect"
							onConfirm={disconnect}
						>
							Disconnect
						</SettingsConfirmButton>
					) : null}
				</div>
			</SettingsRow>
			{isFormOpen && !isWorking ? (
				<ListenBrainzForm
					onConnected={() => {
						setIsFormOpen(false);
						reload();
					}}
				/>
			) : null}
			{connection.isConnected && connection.canShowListening ? (
				<SettingsSwitchRow
					title="Show what I'm listening to"
					description="On your profile, to the people who can see when you're online."
					checked={listening ?? connection.showListening}
					onChange={(next) => void changeListening(next)}
				/>
			) : null}
		</div>
	);
}

/** Settings → Connections → Music. */
export function MeMusicConnect() {
	useConnectNotice();
	const { data, status, reload } = useMusicResource<{
		connections: MusicConnection[];
	}>("connections");

	if (status === "error" && !data) {
		return (
			<SettingsRow title="Couldn't load your music services">
				<button type="button" className={SETTINGS_PILL_CLASS} onClick={reload}>
					Try again
				</button>
			</SettingsRow>
		);
	}
	if (!data) {
		return (
			<p className="py-6 text-muted-foreground text-sm" aria-busy="true">
				Loading your music services
			</p>
		);
	}
	const refresh = () => {
		reload();
		// The diary may be open behind Settings, showing what was synced.
		announceMusicChange();
	};
	return data.connections.map((connection) => (
		<ConnectionRow
			key={connection.provider}
			connection={connection}
			reload={refresh}
		/>
	));
}
