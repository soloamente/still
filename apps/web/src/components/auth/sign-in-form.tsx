"use client";

import { useForm } from "@tanstack/react-form";
import { useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import z from "zod";
import { AuthServerError } from "@/components/auth/auth-motion-field";
import { AuthSubmitButton } from "@/components/auth/auth-submit-button";
import { Field } from "@/components/auth/field";
import { authClient } from "@/lib/auth-client";
import { focusFirstInvalidField } from "@/lib/auth-field-a11y";

const schema = z.object({
	email: z.email("Enter a valid email"),
	password: z.string().min(1, "Enter your password"),
});

export function SignInForm({ redirectTo = "/home" }: { redirectTo?: string }) {
	const router = useRouter();
	const reduceMotion = useReducedMotion();
	const formRef = useRef<HTMLFormElement>(null);
	const [serverError, setServerError] = useState<string | null>(null);

	const form = useForm({
		defaultValues: { email: "", password: "" },
		validators: { onSubmit: schema },
		onSubmitInvalid: () => focusFirstInvalidField(formRef.current),
		onSubmit: async ({ value }) => {
			setServerError(null);
			await authClient.signIn.email(value, {
				onSuccess: () => {
					toast.success("Welcome back");
					router.replace(redirectTo);
					router.refresh();
				},
				onError: (err) => {
					// Inline alert is announced; no duplicate toast.
					setServerError(err.error.message || "Could not sign you in");
				},
			});
		},
	});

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
			</form>
		</div>
	);
}
