"use client";

import { cn } from "@still/ui/lib/utils";
import { OTPInput, OTPInputGroup, OTPInputSlot } from "@ui-sdk/react/otp-input";
import { type FormEvent, useId, useRef, useState } from "react";

import { AUTH_TEXT_BUTTON_CLASS } from "@/components/auth/sign-in-code-step";
import { OnboardingStepHeading } from "@/components/onboarding/flow/onboarding-step-heading";
import { useEmailCode } from "@/components/onboarding/flow/use-email-code";
import {
	OnboardingFieldInput,
	OnboardingPrimaryButton,
	OnboardingSecondaryButton,
} from "@/components/onboarding/onboarding-form-controls";
import type { OnboardingActions } from "@/lib/onboarding-actions";
import { SIGN_IN_CODE_LENGTH } from "@/lib/sign-in-code";

const SLOTS = Array.from({ length: SIGN_IN_CODE_LENGTH }, (_, index) => index);

/** Confirms the email with the 6-digit code sent to it. */
export function VerifyPanel({
	accountEmail,
	actions,
	reason,
	alternative,
	onConfirmed,
}: {
	accountEmail: string;
	actions: Pick<OnboardingActions, "sendEmailCode" | "confirmEmail">;
	/** Finishes "Enter it to …". */
	reason: string;
	alternative?: { label: string; onChoose: () => void };
	onConfirmed: () => void;
}) {
	const code = useEmailCode({ accountEmail, actions, onConfirmed });
	const [isEditing, setIsEditing] = useState(false);
	const errorId = useId();
	const panelRef = useRef<HTMLDivElement>(null);

	async function resend() {
		if (await code.send(code.email)) {
			panelRef.current?.querySelector("input")?.focus();
		}
	}

	if (isEditing) {
		return (
			<EmailForm
				error={code.error}
				initialEmail={code.email}
				isSending={code.isSending}
				onCancel={() => {
					code.clearError();
					setIsEditing(false);
				}}
				onSubmit={async (email) => {
					if (await code.send(email)) setIsEditing(false);
				}}
			/>
		);
	}

	return (
		<div
			className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8"
			ref={panelRef}
		>
			<OnboardingStepHeading takesFocus={false} title="Check your email">
				{code.isSending ? "Sending a" : "We sent a"} {SIGN_IN_CODE_LENGTH}-digit
				code to{" "}
				<span className="break-words font-medium text-foreground">
					{code.email}
				</span>
				. Enter it to {reason}.
			</OnboardingStepHeading>

			<div className="flex flex-col gap-3">
				<OTPInput
					aria-busy={code.isChecking}
					aria-describedby={errorId}
					aria-invalid={code.error ? true : undefined}
					aria-label={`${SIGN_IN_CODE_LENGTH}-digit code`}
					autoFocus
					className="relative w-full"
					maxLength={SIGN_IN_CODE_LENGTH}
					onValueChange={code.setCode}
					onValueCommit={(typed) => void code.check(typed)}
					readOnly={code.isChecking}
					value={code.code}
				>
					<OTPInputGroup className="grid grid-cols-6 gap-2">
						{SLOTS.map((index) => (
							<OTPInputSlot
								className={cn(
									"flex aspect-[4/5] items-center justify-center rounded-2xl bg-card font-semibold text-3xl text-foreground tabular-nums transition-opacity duration-200 data-active:ring-2 data-active:ring-foreground/50",
									code.isChecking && "opacity-50",
									code.error && "bg-destructive/12",
								)}
								index={index}
								key={index}
							/>
						))}
					</OTPInputGroup>
				</OTPInput>
				<p
					aria-live="polite"
					className={cn(
						"min-h-5 text-pretty text-center text-sm",
						code.error ? "text-destructive" : "text-muted-foreground",
					)}
					id={errorId}
				>
					{code.error ??
						(code.isChecking
							? "Checking your code…"
							: "Can't find it? Look in your spam folder.")}
				</p>
			</div>

			<div className="flex flex-col gap-3">
				<OnboardingSecondaryButton
					className="w-full tabular-nums"
					disabled={code.secondsLeft > 0 || code.isSending || code.isChecking}
					onClick={() => void resend()}
				>
					{code.isSending
						? "Sending…"
						: code.secondsLeft > 0
							? `Send a new code in ${code.secondsLeft}s`
							: "Send a new code"}
				</OnboardingSecondaryButton>
				<div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
					<button
						className={cn(AUTH_TEXT_BUTTON_CLASS, "h-10")}
						disabled={code.isChecking || code.isSending}
						onClick={() => {
							code.clearError();
							setIsEditing(true);
						}}
						type="button"
					>
						Use a different email
					</button>
					{alternative ? (
						<button
							className={cn(AUTH_TEXT_BUTTON_CLASS, "h-10")}
							disabled={code.isChecking}
							onClick={alternative.onChoose}
							type="button"
						>
							{alternative.label}
						</button>
					) : null}
				</div>
			</div>
		</div>
	);
}

/** For an address that was mistyped at sign-up. */
function EmailForm({
	initialEmail,
	isSending,
	error,
	onSubmit,
	onCancel,
}: {
	initialEmail: string;
	isSending: boolean;
	error: string | null;
	onSubmit: (email: string) => void;
	onCancel: () => void;
}) {
	const [email, setEmail] = useState(initialEmail);
	const fieldId = useId();

	function submit(event: FormEvent) {
		event.preventDefault();
		if (!isSending) onSubmit(email.trim().toLowerCase());
	}

	return (
		<form
			className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6"
			onSubmit={submit}
		>
			<OnboardingStepHeading title="Use a different email">
				We'll send a code there, and you'll sign in with it from now on.
			</OnboardingStepHeading>
			<div className="flex flex-col gap-2">
				<label
					className="font-medium text-foreground text-sm"
					htmlFor={fieldId}
				>
					Email
				</label>
				<OnboardingFieldInput
					aria-describedby={`${fieldId}-error`}
					aria-invalid={error ? true : undefined}
					autoCapitalize="none"
					autoComplete="email"
					id={fieldId}
					onChange={(event) => setEmail(event.target.value)}
					required
					spellCheck={false}
					type="email"
					value={email}
				/>
				<p
					aria-live="polite"
					className="min-h-5 text-destructive text-sm"
					id={`${fieldId}-error`}
				>
					{error}
				</p>
			</div>
			<div className="flex flex-col gap-2">
				<OnboardingPrimaryButton
					className="w-full"
					disabled={isSending || email.trim() === ""}
					type="submit"
				>
					{isSending ? "Sending…" : "Send code"}
				</OnboardingPrimaryButton>
				<OnboardingSecondaryButton
					className="w-full"
					disabled={isSending}
					nested
					onClick={onCancel}
				>
					Back to the code
				</OnboardingSecondaryButton>
			</div>
		</form>
	);
}
