"use client";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { toast } from "@/lib/toast";
import { explicitNotice } from "./explicit";
import type { ExplicitAccess } from "./music-types";

export function showExplicitNotice(
	what: "song" | "album" | "video",
	access: ExplicitAccess | null,
): void {
	if (!access || access === "allowed") return;
	const { text, action } = explicitNotice(what, access);
	toast.message(text, {
		// A second press shows the same one again, not another.
		id: "explicit",
		action: action && {
			label: action.label,
			...(action.href
				? { href: action.href }
				: { onClick: openGuestAccountDialog }),
		},
	});
}
