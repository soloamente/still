"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { authClient } from "@/lib/auth-client";
import { startVisiblePoll } from "@/lib/document-visibility";
import { lastCiderSync, syncCider, useHasCider } from "@/lib/music/cider";
import { musicRequest } from "@/lib/music/music-client";
import type { MusicConnection } from "@/lib/music/music-types";
import { shouldRefreshRouteAfterMutation } from "@/lib/router-refresh-after-mutation";

const STALE_AFTER_MS = 6 * 60 * 60_000;
/** Cider may be closed, or the last try failed. */
const RETRY_MS = 10 * 60_000;

/**
 * Only this browser can read Cider, so an open Sense page keeps the library
 * fresh. Quiet: the person didn't ask, and it tries again by itself.
 */
export function CiderLibrarySync() {
	const { data: session } = authClient.useSession();
	const userId = session?.user?.id;
	const isOn = useHasCider() && Boolean(userId);
	const router = useRouter();
	const pathname = usePathname();
	const onSynced = useRef(() => {});
	useEffect(() => {
		onSynced.current = () => {
			if (shouldRefreshRouteAfterMutation(pathname)) router.refresh();
		};
	}, [pathname, router]);

	useEffect(() => {
		if (!isOn) return;
		let triedAt = 0;
		async function check() {
			const now = Date.now();
			if (now - lastCiderSync() < STALE_AFTER_MS) return;
			if (now - triedAt < RETRY_MS) return;
			triedAt = now;
			try {
				// This browser's Cider may belong to another account's connection.
				const { connections } = await musicRequest<{
					connections: MusicConnection[];
				}>("connections");
				const isConnected = connections.some(
					(entry) => entry.provider === "cider" && entry.isConnected,
				);
				if (!isConnected) return;
				await syncCider();
				onSynced.current();
			} catch (error) {
				console.warn("[music] Cider's library wasn't read", error);
			}
		}
		void check();
		return startVisiblePoll(() => void check(), RETRY_MS);
	}, [isOn]);

	return null;
}
