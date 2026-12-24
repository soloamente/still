import { describe, expect, test } from "bun:test";

import { ConfirmEmailCodeEmail } from "./confirm-email-code";
import { DeleteAccountEmail } from "./delete-account";
import { renderAuthEmail } from "./render-email";
import { ResetPasswordEmail } from "./reset-password";
import { SignInCodeEmail } from "./sign-in-code";

describe("auth email templates", () => {
	test("reset password includes url and 1 hour copy", async () => {
		const url = "https://sense.fans/reset-password?token=xyz";
		const { html, text } = await renderAuthEmail(
			ResetPasswordEmail({ url }),
			"Reset your Sense password",
		);
		expect(html).toContain(url);
		expect(text).toContain("1 hour");
	});

	test("delete account includes permanently copy", async () => {
		const url = "https://sense.fans/api/auth/delete-user/callback?token=abc";
		const { text } = await renderAuthEmail(
			DeleteAccountEmail({ url }),
			"Confirm your Sense account deletion",
		);
		expect(text).toContain(url);
		expect(text.toLowerCase()).toContain("permanently");
		expect(text).toContain("24 hours");
	});

	test("confirm-email code shows the code and never mentions signing in", async () => {
		const { html, text } = await renderAuthEmail(
			ConfirmEmailCodeEmail({ code: "482913" }),
			"Your Sense code",
		);
		expect(html).toContain("482913");
		expect(text).toContain("10 minutes");
		expect(text.toLowerCase()).not.toContain("sign-in");
		expect(html).not.toContain("Paste this link");
	});

	test("sign-in code shows the code and 10 minutes, with no link", async () => {
		const { html, text } = await renderAuthEmail(
			SignInCodeEmail({ code: "482913" }),
			"Your Sense sign-in code",
		);
		expect(html).toContain("482913");
		expect(text).toContain("482913");
		expect(text).toContain("10 minutes");
		expect(text).toContain("This code expires");
		expect(html).not.toContain("Paste this link");
	});
});
