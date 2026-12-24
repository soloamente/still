import { EMAIL_SIGN_IN_CODE } from "../lib/sign-in-methods";
import { AuthEmailLayout, AuthEmailParagraph } from "./layout";

/** Code that confirms an address during setup (`emailOTP`, "email-verification"). */
export function ConfirmEmailCodeEmail({ code }: { code: string }) {
	return (
		<AuthEmailLayout
			code={code}
			expires={`${EMAIL_SIGN_IN_CODE.expiresInSeconds / 60} minutes`}
			footer="If you didn't create a Sense account, you can ignore this email."
			kicker="Confirm your email"
			preview={`Your Sense code is ${code}.`}
			title="Your code"
		>
			<AuthEmailParagraph>
				Enter this code in Sense to finish setting up your account.
			</AuthEmailParagraph>
			<AuthEmailParagraph muted>
				Don't share it with anyone. Sense will never ask you for it.
			</AuthEmailParagraph>
		</AuthEmailLayout>
	);
}
