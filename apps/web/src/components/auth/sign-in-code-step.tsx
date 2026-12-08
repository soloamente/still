"use client";

import { useForm } from "@tanstack/react-form";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import z from "zod";
import { AuthServerError } from "@/components/auth/auth-motion-field";
import { AuthSubmitButton } from "@/components/auth/auth-submit-button";
import { Field } from "@/components/auth/field";
import { authClient } from "@/lib/auth-client";
import { focusFirstInvalidField } from "@/lib/auth-field-a11y";
import {
	resendSecondsLeft,
	SIGN_IN_CODE_LENGTH,
	sanitizeSignInCode,
	sendSignInCodeErrorMessage,
	signInCodeErrorMessage,
} from "@/lib/sign-in-code";

const schema = z.object({
	code: z
		.string()
		.regex(
			new RegExp(`^\\d{${SIGN_IN_CODE_LENGTH}}$`),
			`Enter the ${SIGN_IN_CODE_LENGTH}-digit code`,
		),
});

export const AUTH_TEXT_BUTTON_CLASS =
	"cursor-pointer rounded-lg px-1 font-medium text-muted-foreground text-sm underline-offset-4 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-foreground/35 disabled:cursor-not-allowed disabled:opacity-60 [@media(hover:hover)]:hover:text-foreground [@media(hover:hover)]:hover:underline";

/**
 * Step 2 of email-code sign-in: one numeric field for the emailed code, plus
 * **Resend code** (30s cooldown) and **Use a different email**.
 */
export function SignInCodeStep({
	email,
	initialSentAt,
	onBack,
	onSignedIn,
}: {
	email: string;
	/** `Date.now()` when the first code was sent — starts the resend cooldown. */
	initialSentAt: number;
	onBack: () => void;
	onSignedIn: () => void;
}) {
	const reduceMotion = useReducedMotion();
	const formRef = useRef<HTMLFormElement>(null);
	const [serverError, setServerError] = useState<string | null>(null);
	const [sentAt, setSentAt] = useState(initialSentAt);
	const [now, setNow] = useState(initialSentAt);
	const [isResending, setIsResending] = useState(false);
	const [resendNotice, setResendNotice] = useState<string | null>(null);
	const secondsLeft = resendSecondsLeft(sentAt, now);

	// Tick only while the cooldown runs.
	useEffect(() => {
		if (secondsLeft <= 0) return;
		const id = window.setInterval(() => setNow(Date.now()), 1000);
		return () => window.clearInterval(id);
	}, [secondsLeft]);

	const focusCode = () =>
		formRef.current?.querySelector<HTMLInputElement>("input")?.focus();

	// Land on the code field when the step opens.
	useEffect(() => {
		formRef.current?.querySelector<HTMLInputElement>("input")?.focus();
	}, []);

	const form = useForm({
		defaultValues: { code: "" },
		validators: { onSubmit: schema },
		onSubmitInvalid: () => focusFirstInvalidField(formRef.current),
		onSubmit: async ({ value }) => {
			setServerError(null);
			setResendNotice(null);
			const { error } = await authClient.signIn.emailOtp({
				email,
				otp: value.code,
			});
			if (error) {
				setServerError(signInCodeErrorMessage(error));
				focusCode();
				return;
			}
			onSignedIn();
		},
	});

	const resend = async () => {
		setIsResending(true);
		setServerError(null);
		setResendNotice(null);
		const { error } = await authClient.emailOtp.sendVerificationOtp({
			email,
			type: "sign-in",
		});
		setIsResending(false);
		if (error) {
			setServerError(sendSignInCodeErrorMessage(error));
			return;
		}
		const sentNow = Date.now();
		setSentAt(sentNow);
		setNow(sentNow);
		form.setFieldValue("code", "");
		setResendNotice("New code sent. Older codes no longer work.");
		focusCode();
	};

	const resendLabel = isResending
		? "Sending…"
		: secondsLeft > 0
			? `Resend code in ${secondsLeft}s`
			: "Resend code";

	return (
		<div className="mx-auto w-full min-w-0 max-w-sm">
			<form
				aria-labelledby="sign-in-code-heading"
				className="space-y-3"
				noValidate
				onSubmit={(e) => {
					e.preventDefault();
					e.stopPropagation();
					form.handleSubmit();
				}}
				ref={formRef}
			>
				<div className="space-y-1 text-center">
					<h2 className="font-semibold text-base" id="sign-in-code-heading">
						Check your email
					</h2>
					<p className="text-pretty text-muted-foreground text-sm">
						Enter the {SIGN_IN_CODE_LENGTH}-digit code we sent to{" "}
						<span className="break-all font-medium text-foreground">
							{email}
						</span>
						.
					</p>
				</div>

				<form.Field name="code">
					{(field) => (
						<Field
							autoComplete="one-time-code"
							field={field}
							inputClassName="text-center font-medium tracking-[0.4em] tabular-nums"
							inputMode="numeric"
							label="Sign-in code"
							maxLength={SIGN_IN_CODE_LENGTH}
							pattern="[0-9]*"
							required
							spellCheck={false}
							transformValue={sanitizeSignInCode}
						/>
					)}
				</form.Field>

				<AuthServerError message={serverError} />
				<p
					aria-live="polite"
					className={
						resendNotice
							? "text-center text-muted-foreground text-xs"
							: "sr-only"
					}
				>
					{resendNotice ?? ""}
				</p>

				<form.Subscribe selector={(state) => state.isSubmitting}>
					{(isSubmitting) => (
						<AuthSubmitButton
							busyLabel="Checking code…"
							isSubmitting={isSubmitting}
							reduceMotion={reduceMotion}
						>
							Sign in
						</AuthSubmitButton>
					)}
				</form.Subscribe>

				<div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
					<button
						className={AUTH_TEXT_BUTTON_CLASS}
						disabled={secondsLeft > 0 || isResending}
						onClick={resend}
						type="button"
					>
						{resendLabel}
					</button>
					<button
						className={AUTH_TEXT_BUTTON_CLASS}
						onClick={onBack}
						type="button"
					>
						Use a different email
					</button>
				</div>
			</form>
		</div>
	);
}
