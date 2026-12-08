/** `?steam=` values the Settings Connect Steam callback can return with. */
export const STEAM_CONNECT_NOTICE_PARAM = "steam";

/** Message for a Connect Steam outcome, or null when there is nothing to say. */
export function steamConnectNoticeMessage(value: string | null): string | null {
	if (value === "already_linked") {
		return "That Steam account is already connected to another Sense account.";
	}
	return null;
}
