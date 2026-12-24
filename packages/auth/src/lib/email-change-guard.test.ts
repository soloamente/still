import { describe, expect, test } from "bun:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { emailOTP } from "better-auth/plugins";

import { emailChangeGuard } from "./email-change-guard";

/** Better Auth itself, in memory, with the settings setup relies on. */
async function signedUp() {
	const db = { user: [], session: [], account: [], verification: [] };
	const sent: { email: string; otp: string; type: string }[] = [];
	const auth = betterAuth({
		baseURL: "http://localhost:3001",
		secret: "a-test-secret-that-is-long-enough-to-use",
		database: memoryAdapter(db),
		emailAndPassword: { enabled: true },
		emailVerification: { autoSignInAfterVerification: true },
		session: { cookieCache: { enabled: true, maxAge: 300 } },
		rateLimit: { enabled: false },
		hooks: { before: emailChangeGuard },
		plugins: [
			emailOTP({
				storeOTP: "hashed",
				changeEmail: { enabled: true },
				sendVerificationOTP: async (mail) => void sent.push(mail),
			}),
		],
	});
	const cookies = new Map<string, string>();
	async function post(path: string, body: unknown) {
		const res = await auth.handler(
			new Request(`http://localhost:3001/api/auth${path}`, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					origin: "http://localhost:3001",
					cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
				},
				body: JSON.stringify(body),
			}),
		);
		for (const line of res.headers.getSetCookie()) {
			const [pair = ""] = line.split(";");
			const at = pair.indexOf("=");
			cookies.set(pair.slice(0, at), pair.slice(at + 1));
		}
		return res;
	}
	await post("/sign-up/email", {
		email: "typo@example.com",
		password: "correct horse battery",
		name: "Mia",
	});
	const users = db.user as { email: string; emailVerified: boolean }[];
	return { post, sent, users };
}

describe("confirming an email during setup", () => {
	test("the emailed code confirms it", async () => {
		const { post, sent, users } = await signedUp();
		const email = "typo@example.com";
		await post("/email-otp/send-verification-otp", {
			email,
			type: "email-verification",
		});
		const wrong = await post("/email-otp/verify-email", { email, otp: "nope" });
		expect(wrong.status).toBe(400);
		expect(users[0]?.emailVerified).toBe(false);

		const right = await post("/email-otp/verify-email", {
			email,
			otp: sent[0]?.otp,
		});
		expect(right.status).toBe(200);
		expect(users[0]?.emailVerified).toBe(true);
	});

	test("a mistyped address can be corrected, then can't be moved again", async () => {
		const { post, sent, users } = await signedUp();
		const newEmail = "mia@example.com";
		await post("/email-otp/request-email-change", { newEmail });
		expect(sent[0]).toMatchObject({ email: newEmail, type: "change-email" });

		const changed = await post("/email-otp/change-email", {
			newEmail,
			otp: sent[0]?.otp,
		});
		expect(changed.status).toBe(200);
		expect(users[0]).toMatchObject({ email: newEmail, emailVerified: true });

		const again = await post("/email-otp/request-email-change", {
			newEmail: "thief@example.com",
		});
		expect(again.status).toBe(403);
		expect(sent).toHaveLength(1);
	});
});
