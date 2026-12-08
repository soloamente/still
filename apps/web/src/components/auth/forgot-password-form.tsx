"use client";

import { useForm } from "@tanstack/react-form";
import { motion, useReducedMotion } from "motion/react";
import { useRef, useState } from "react";
import z from "zod";
import { AuthSubmitButton } from "@/components/auth/auth-submit-button";
import { Field } from "@/components/auth/field";
import { authClient } from "@/lib/auth-client";
import { focusFirstInvalidField } from "@/lib/auth-field-a11y";

const schema = z.object({
	email: z.email("Enter a valid email"),
});

/**
 * Request a password-reset email. Always shows neutral success copy so we do not
 * reveal whether the address exists in our system.
 */
export function ForgotPasswordForm() {
	const reduceMotion = useReducedMotion();
	const formRef = useRef<HTMLFormElement>(null);
	const [submitted, setSubmitted] = useState(false);

	const form = useForm({
		defaultValues: { email: "" },
		validators: { onSubmit: schema },
		onSubmitInvalid: () => focusFirstInvalidField(formRef.current),
		onSubmit: async ({ value }) => {
			try {
				await authClient.requestPasswordReset({
					email: value.email,
					redirectTo: "/reset-password",
				});
			} catch {
				// Still show neutral success — avoids email enumeration on network errors too.
			}
			setSubmitted(true);
		},
	});

	if (submitted) {
		return (
			<div className="mx-auto w-full min-w-0 max-w-sm">
				<motion.p
					animate={{ opacity: 1 }}
					className="text-pretty text-center text-muted-foreground text-sm outline-none"
					initial={{ opacity: 0 }}
					// The form just unmounted: move focus here so keyboard and
					// screen-reader users land on the confirmation.
					ref={(node) => node?.focus()}
					role="status"
					tabIndex={-1}
					transition={{ duration: 0.2 }}
				>
					If that email exists, we sent a link.
				</motion.p>
			</div>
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
							autoComplete="email"
							field={field}
							label="Email"
							required
							spellCheck={false}
							type="email"
						/>
					)}
				</form.Field>

				<form.Subscribe selector={(state) => state.isSubmitting}>
					{(isSubmitting) => (
						<AuthSubmitButton
							busyLabel="Sending reset link…"
							isSubmitting={isSubmitting}
							reduceMotion={reduceMotion}
						>
							Send reset link
						</AuthSubmitButton>
					)}
				</form.Subscribe>
			</form>
		</div>
	);
}
