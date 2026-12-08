"use client";

import { useEffect } from "react";
import { captureReferralClient } from "@/lib/capture-referral-client";
import { clearReferralCookie, readReferralCookie } from "@/lib/referral-cookie";

/**
 * Links a pending friend invite (`still:referral:v1` cookie) once the new patron
 * reaches onboarding — covers email and social sign-ups with one code path.
 * Silent: a rejected code must not interrupt onboarding.
 */
export function PendingReferralCapture() {
	useEffect(() => {
		const referralCode = readReferralCookie();
		if (!referralCode) return;
		captureReferralClient(referralCode)
			.then((result) => {
				if (!result.ok) {
					console.warn("[referral] capture rejected:", result.message);
				}
			})
			.catch((error: unknown) => {
				console.error("[referral] capture failed", error);
			})
			.finally(clearReferralCookie);
	}, []);

	return null;
}
