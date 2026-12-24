/**
 * Pure helpers for `POST /api/waitlist` — no DB or env access, so they stay
 * unit-testable and safe to import from route tests that mock `./waitlist`.
 */

/** Where the email was entered on the landing page (`waitlist_signup.source`). */
export const WAITLIST_SOURCES = ["hero", "mid", "closing"] as const;
export type WaitlistSource = (typeof WAITLIST_SOURCES)[number];

/** Interests the landing page may send; anything else is dropped silently. */
export const WAITLIST_INTERESTS = [
	"movies",
	"tv",
	"games",
	"music",
	"anime",
] as const;
export type WaitlistInterest = (typeof WAITLIST_INTERESTS)[number];

/** Same cookie the web proxy writes for `?ref=` (see web `referral-cookie.ts`). */
const REFERRAL_COOKIE_NAME = "still:referral:v1";

/** RFC 5321 caps a full address at 254 characters. */
const EMAIL_MAX_LENGTH = 254;

/** Deliberately loose: one `@`, no spaces, a dot in the domain and a 2+ char TLD. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Lowercased, trimmed address — or `null` when it can't be a real inbox. */
export function normalizeWaitlistEmail(raw: string): string | null {
	const email = raw.trim().toLowerCase();
	if (!email || email.length > EMAIL_MAX_LENGTH) return null;
	return EMAIL_PATTERN.test(email) ? email : null;
}

/** Known interests only, deduplicated, in the order the patron picked them. */
export function normalizeWaitlistInterests(
	raw: readonly string[] | undefined,
): WaitlistInterest[] {
	if (!raw) return [];
	const known = new Set<string>(WAITLIST_INTERESTS);
	const picked: WaitlistInterest[] = [];
	for (const value of raw) {
		if (known.has(value) && !picked.includes(value as WaitlistInterest)) {
			picked.push(value as WaitlistInterest);
		}
	}
	return picked;
}

/** Referral code from the forwarded `Cookie` header, normalized like the web helper. */
export function readReferralCodeFromCookieHeader(
	header: string | null,
): string | null {
	if (!header) return null;
	const prefix = `${REFERRAL_COOKIE_NAME}=`;
	const part = header
		.split(";")
		.map((p) => p.trim())
		.find((p) => p.startsWith(prefix));
	if (!part) return null;
	let value: string;
	try {
		value = decodeURIComponent(part.slice(prefix.length)).trim().toLowerCase();
	} catch {
		return null;
	}
	if (!value || value.length > 64 || !/^[a-z0-9_-]+$/.test(value)) return null;
	return value;
}

/**
 * Best-effort client IP for the anonymous rate limit. Requests reach Elysia via
 * the Next rewrite / Vercel / Cloudflare, so the socket address is a proxy —
 * read the forwarded headers instead. All unknown callers share one bucket.
 */
export function waitlistClientIp(headers: Headers): string {
	const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
	if (forwarded) return forwarded;
	return (
		headers.get("cf-connecting-ip")?.trim() ||
		headers.get("x-real-ip")?.trim() ||
		"unknown"
	);
}

/** Confirmation mail — static copy, no patron input is interpolated. */
export function buildWaitlistConfirmationEmail(args: { appOrigin: string }): {
	subject: string;
	text: string;
	html: string;
} {
	const origin = args.appOrigin.replace(/\/$/, "");
	const subject = "You're on the Sense waitlist";
	const text = [
		"Thanks for joining the Sense waitlist.",
		"",
		"We're opening Sense in waves. When your spot comes up, we'll email you an invite code — you'll need it to create your account.",
		"",
		"Nothing to do until then.",
		"",
		origin,
	].join("\n");
	const html = [
		"<p>Thanks for joining the Sense waitlist.</p>",
		"<p>We're opening Sense in waves. When your spot comes up, we'll email you an <strong>invite code</strong> — you'll need it to create your account.</p>",
		"<p>Nothing to do until then.</p>",
		`<p><a href="${origin}">${origin.replace(/^https?:\/\//, "")}</a></p>`,
	].join("");
	return { subject, text, html };
}
