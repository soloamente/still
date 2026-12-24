import { db, waitlistSignup } from "@still/db";

import { makeId } from "./cuid";
import {
	buildWaitlistConfirmationEmail,
	type WaitlistInterest,
	type WaitlistSource,
} from "./waitlist-input";

/**
 * Idempotent insert keyed on the (already normalized) email. `created` is
 * true only for the first join, which is the only time we send mail — repeat
 * submissions are a silent no-op so the API can't be used to spam an inbox.
 */
export async function joinWaitlist(input: {
	email: string;
	source: WaitlistSource;
	interests: WaitlistInterest[];
	referralCode: string | null;
}): Promise<{ created: boolean }> {
	const inserted = await db
		.insert(waitlistSignup)
		.values({
			id: makeId(),
			email: input.email,
			source: input.source,
			interests: input.interests,
			referralCode: input.referralCode,
		})
		.onConflictDoNothing({ target: waitlistSignup.email })
		.returning({ id: waitlistSignup.id });
	return { created: inserted.length > 0 };
}

/** Sends the confirmation mail; never throws — the row is already saved. */
export async function sendWaitlistConfirmation(email: string): Promise<void> {
	try {
		// Lazy import: `send-email` reads validated env at call time (same as watchlist alerts).
		const { sendEmail } = await import("@still/auth/lib/send-email");
		const appOrigin =
			process.env.WEB_APP_ORIGIN?.trim() ||
			process.env.BETTER_AUTH_URL?.trim() ||
			"https://sense.app";
		await sendEmail({
			to: email,
			...buildWaitlistConfirmationEmail({ appOrigin }),
		});
	} catch (err) {
		// Never log the address — only that the send failed and why.
		console.error("[waitlist] confirmation email failed", err);
	}
}
