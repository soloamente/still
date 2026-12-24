"use client";

import { useEffect } from "react";
import {
	STEAM_CONNECT_NOTICE_PARAM,
	steamConnectNoticeMessage,
} from "@/lib/steam-connect-notice";
import { toast } from "@/lib/toast";

/**
 * Shows the Connect Steam callback outcome (`?steam=already_linked`) once, then
 * drops the param so a refresh doesn't repeat it.
 */
export function MeSteamConnectNotice() {
	useEffect(() => {
		const url = new URL(window.location.href);
		const message = steamConnectNoticeMessage(
			url.searchParams.get(STEAM_CONNECT_NOTICE_PARAM),
		);
		if (!message) return;
		toast.error(message);
		url.searchParams.delete(STEAM_CONNECT_NOTICE_PARAM);
		window.history.replaceState(window.history.state, "", url.toString());
	}, []);
	return null;
}
