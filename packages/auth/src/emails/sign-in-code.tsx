import { AuthEmailLayout, AuthEmailParagraph } from "./layout";

/** Minutes a sign-in code stays valid — matches `emailOTP({ expiresIn })`. */
export const SIGN_IN_CODE_EXPIRES_MINUTES = 10;

/**
 * Email sign-in code (`emailOTP`, type "sign-in"). The copy never says whether
 * an account exists: a code for a new email creates the account.
 */
export function SignInCodeEmail({ code }: { code: string }) {
	return (
		<AuthEmailLayout
			code={code}
			expires={`${SIGN_IN_CODE_EXPIRES_MINUTES} minutes`}
			footer="If you didn't try to sign in to Sense, you can ignore this email."
			kicker="Sign-in code"
			preview={`Your Sense sign-in code is ${code}.`}
			title="Your sign-in code"
		>
			<AuthEmailParagraph>
				Enter this code on the Sense sign-in page to continue.
			</AuthEmailParagraph>
			<AuthEmailParagraph muted>
				Don't share it with anyone. Sense will never ask you for it.
			</AuthEmailParagraph>
		</AuthEmailLayout>
	);
}
