"use client";

import { useForm } from "@tanstack/react-form";
import { useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import z from "zod";
import { AuthServerError } from "@/components/auth/auth-motion-field";
import { AuthSubmitButton } from "@/components/auth/auth-submit-button";
import { Field } from "@/components/auth/field";
import { PasskeySignInButton } from "@/components/auth/passkey-sign-in-button";
import {
	AUTH_TEXT_BUTTON_CLASS,
	SignInCodeStep,
} from "@/components/auth/sign-in-code-step";
import { authClient } from "@/lib/auth-client";
import { focusFirstInvalidField } from "@/lib/auth-field-a11y";
import { sendSignInCodeErrorMessage } from "@/lib/sign-in-code";
import { toast } from "@/lib/toast";

const schema = z.object({
	email: z.email("Enter a valid email"),
	password: z.string().min(1, "Enter your password"),
});

const emailOnly = z.email();

type CodeStep = { email: string; sentAt: number };

export function SignInForm({ redirectTo = "/home" }: { redirectTo?: string }) {
	const router = useRouter();
	const reduceMotion = useReducedMotion();
	const formRef = useRef<HTMLFormElement>(null);
	const [serverError, setServerError] = useState<string | null>(null);
	const [codeStep, setCodeStep] = useState<CodeStep | null>(null);
	const [isSendingCode, setIsSendingCode] = useState(false);

	/** Shared success path — the `(app)` gate sends brand-new patrons to onboarding. */
	const finishSignIn = (message: string) => {
		toast.success(message);
		router.replace(redirectTo);
		router.refresh();
	};

	const form = useForm({
		defaultValues: { email: "", password: "" },
		validators: { onSubmit: schema },
		onSubmitInvalid: () => focusFirstInvalidField(formRef.current),
		onSubmit: async ({ value }) => {
			setServerError(null);
			await authClient.signIn.email(value, {
				onSuccess: () => finishSignIn("Welcome back"),
				onError: (err) => {
					// Inline alert is announced; no duplicate toast.
					setServerError(err.error.message || "Couldn't sign you in");
				},
			});
		},
	});

	const sendCode = async () => {
		setServerError(null);
		const email = form.getFieldValue("email").trim();
		if (!emailOnly.safeParse(email).success) {
			setServerError("Enter your email first, then we'll send you a code.");
			formRef.current?.querySelector<HTMLInputElement>("#email")?.focus();
			return;
		}
		setIsSendingCode(true);
		const { error } = await authClient.emailOtp.sendVerificationOtp({
			email,
			type: "sign-in",
		});
		setIsSendingCode(false);
		if (error) {
			setServerError(sendSignInCodeErrorMessage(error));
			return;
		}
		setCodeStep({ email, sentAt: Date.now() });
	};

	if (codeStep) {
		return (
			<SignInCodeStep
				email={codeStep.email}
				initialSentAt={codeStep.sentAt}
				onBack={() => setCodeStep(null)}
				onSignedIn={() => finishSignIn("You're signed in")}
			/>
		);
	}

	return (
		<div className="mx-auto w-full min-w-0 max-w-sm">
			<form
				className="space-y-3"
				noValidate
				onSubmit={(e) => {
					e.preventDefault();
					e.stopPropagation();
					form.handleSubmit();
				}}
				ref={formRef}
			>
				<form.Field name="email">
					{(field) => (
						<Field
							// `webauthn` lets saved passkeys show in this field's autofill.
							autoComplete="username webauthn"
							field={field}
							label="Email"
							required
							spellCheck={false}
							type="email"
						/>
					)}
				</form.Field>

				<form.Field name="password">
					{(field) => (
						<Field
							autoComplete="current-password"
							field={field}
							label="Password"
							required
							type="password"
						/>
					)}
				</form.Field>

				<AuthServerError message={serverError} />

				<form.Subscribe selector={(state) => state.isSubmitting}>
					{(isSubmitting) => (
						<AuthSubmitButton
							busyLabel="Signing in…"
							isSubmitting={isSubmitting}
							reduceMotion={reduceMotion}
						>
							Sign in
						</AuthSubmitButton>
					)}
				</form.Subscribe>

				<div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
					<button
						aria-busy={isSendingCode || undefined}
						className={`${AUTH_TEXT_BUTTON_CLASS} min-w-44`}
						disabled={isSendingCode}
						onClick={sendCode}
						type="button"
					>
						{isSendingCode ? "Sending code…" : "Email me a code instead"}
					</button>
					<PasskeySignInButton
						className={AUTH_TEXT_BUTTON_CLASS}
						onError={setServerError}
						onSignedIn={() => finishSignIn("Welcome back")}
					/>
				</div>
			</form>
		</div>
	);
}
