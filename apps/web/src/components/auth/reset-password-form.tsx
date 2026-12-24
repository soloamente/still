"use client";

import { useForm } from "@tanstack/react-form";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import z from "zod";
import { AuthServerError } from "@/components/auth/auth-motion-field";
import { AuthSubmitButton } from "@/components/auth/auth-submit-button";
import { Field } from "@/components/auth/field";
import { authClient } from "@/lib/auth-client";
import { focusFirstInvalidField } from "@/lib/auth-field-a11y";
import { toast } from "@/lib/toast";

const schema = z
	.object({
		password: z.string().min(8, "At least 8 characters"),
		confirmPassword: z.string().min(8, "At least 8 characters"),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: "Passwords do not match",
		path: ["confirmPassword"],
	});

/** Shown when the reset token is missing or Better Auth flagged it invalid. */
function ResetPasswordInvalidPanel() {
	return (
		<div className="mx-auto w-full min-w-0 max-w-sm space-y-4">
			<motion.p
				animate={{ opacity: 1 }}
				className="text-center text-destructive text-sm"
				initial={{ opacity: 0 }}
				role="alert"
				transition={{ duration: 0.2 }}
			>
				This reset link is invalid or has expired.
			</motion.p>
			<p className="text-center text-muted-foreground text-sm">
				<Link
					className="font-medium text-foreground underline-offset-4 hover:underline"
					href="/forgot-password"
				>
					Request a new link
				</Link>
			</p>
		</div>
	);
}

function ResetPasswordFormFields({ token }: { token: string }) {
	const router = useRouter();
	const reduceMotion = useReducedMotion();
	const formRef = useRef<HTMLFormElement>(null);
	const [serverError, setServerError] = useState<string | null>(null);

	const form = useForm({
		defaultValues: { password: "", confirmPassword: "" },
		validators: { onSubmit: schema },
		onSubmitInvalid: () => focusFirstInvalidField(formRef.current),
		onSubmit: async ({ value }) => {
			setServerError(null);
			const { error } = await authClient.resetPassword({
				newPassword: value.password,
				token,
			});
			if (error) {
				setServerError(error.message || "Couldn't reset your password");
				return;
			}
			toast.success("Password updated");
			router.replace("/sign-in");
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
				<form.Field name="password">
					{(field) => (
						<Field
							autoComplete="new-password"
							field={field}
							label="New password"
							minLength={8}
							required
							type="password"
						/>
					)}
				</form.Field>

				<form.Field name="confirmPassword">
					{(field) => (
						<Field
							autoComplete="new-password"
							field={field}
							label="Confirm password"
							minLength={8}
							required
							type="password"
						/>
					)}
				</form.Field>

				<AuthServerError message={serverError} />

				<form.Subscribe selector={(state) => state.isSubmitting}>
					{(isSubmitting) => (
						<AuthSubmitButton
							busyLabel="Updating password…"
							isSubmitting={isSubmitting}
							reduceMotion={reduceMotion}
						>
							Update password
						</AuthSubmitButton>
					)}
				</form.Subscribe>
			</form>
		</div>
	);
}

/** Reads `?token=` / `?error=` from the reset email redirect. */
function ResetPasswordFormInner() {
	const searchParams = useSearchParams();
	const token = searchParams.get("token");
	const error = searchParams.get("error");
	const isInvalid = error === "INVALID_TOKEN" || !token;

	if (isInvalid) {
		return <ResetPasswordInvalidPanel />;
	}

	return <ResetPasswordFormFields token={token} />;
}

/** Suspense wrapper — `useSearchParams` must not run outside a boundary. */
export function ResetPasswordForm() {
	return (
		<Suspense fallback={null}>
			<ResetPasswordFormInner />
		</Suspense>
	);
}
