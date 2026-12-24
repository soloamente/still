"use client";

import { cn } from "@still/ui/lib/utils";
import type { AnyFieldApi } from "@tanstack/react-form";
import { useReducedMotion } from "motion/react";
import type * as React from "react";
import { useId, useRef, useState } from "react";
import {
	AuthFieldErrors,
	AuthMotionInput,
	authFieldErrorId,
} from "@/components/auth/auth-motion-field";
import { PasswordPeek, PeekEye } from "@/components/auth/password-peek";
import { isCapsLockOn, passwordToggleLabel } from "@/lib/auth-field-a11y";

/**
 * Floating-label input: the label sits inside the field like a placeholder and
 * shrinks to the top edge on focus / when filled, so it never disappears while
 * typing. Pure CSS (`peer` + `:placeholder-shown`), instant under reduced motion.
 */
const FLOATING_INPUT_CLASS = "peer h-13 pt-5.5 pb-1.5";

const FLOATING_LABEL_CLASS =
	"pointer-events-none absolute top-1/2 left-3.75 origin-left -translate-y-1/2 text-base text-muted-foreground transition-transform duration-150 ease-out motion-reduce:transition-none md:text-[15px] peer-focus:-translate-y-[calc(50%+0.6875rem)] peer-focus:scale-80 peer-[:not(:placeholder-shown)]:-translate-y-[calc(50%+0.6875rem)] peer-[:not(:placeholder-shown)]:scale-80 peer-autofill:-translate-y-[calc(50%+0.6875rem)] peer-autofill:scale-80";

type FieldProps = {
	field: AnyFieldApi;
	label: string;
	helper?: React.ReactNode;
	className?: string;
	inputClassName?: string;
	/** Normalise typed/pasted text before it reaches the form (e.g. digits only). */
	transformValue?: (raw: string) => string;
} & Pick<
	React.ComponentPropsWithoutRef<"input">,
	| "type"
	| "autoComplete"
	| "autoCapitalize"
	| "disabled"
	| "readOnly"
	| "required"
	| "spellCheck"
	| "inputMode"
	| "maxLength"
	| "minLength"
	| "pattern"
>;

/** The one auth field (sign-in, sign-up, forgot / reset password). */
export function Field({
	field,
	label,
	helper,
	className,
	inputClassName,
	transformValue,
	type = "text",
	...input
}: FieldProps) {
	const reduceMotion = useReducedMotion();
	const [isPasswordVisible, setIsPasswordVisible] = useState(false);
	const [isCapsLocked, setIsCapsLocked] = useState(false);
	const capsHintId = useId();
	const inputRef = useRef<HTMLInputElement>(null);
	const textScrollRef = useRef(0);

	const isPassword = type === "password";
	const errorMessage = field.state.meta.errors.find(Boolean) as
		| { message?: string }
		| undefined;
	const errorId = authFieldErrorId(field.name);
	const describedBy =
		[errorMessage ? errorId : null, isCapsLocked ? capsHintId : null]
			.filter(Boolean)
			.join(" ") || undefined;

	const trackCapsLock = (event: React.KeyboardEvent<HTMLInputElement>) => {
		if (isPassword) setIsCapsLocked(isCapsLockOn(event));
	};

	return (
		<div className={cn(className)}>
			<div className="relative">
				<AuthMotionInput
					ref={inputRef}
					aria-describedby={describedBy}
					aria-invalid={errorMessage ? true : undefined}
					className={cn(
						FLOATING_INPUT_CLASS,
						// Kerning off: letters must not shift when the peek hands over.
						isPassword && "pr-12 [font-kerning:none]",
						inputClassName,
					)}
					id={field.name}
					name={field.name}
					onBlur={() => {
						setIsCapsLocked(false);
						field.handleBlur();
					}}
					onChange={(e) =>
						field.handleChange(
							transformValue ? transformValue(e.target.value) : e.target.value,
						)
					}
					onKeyDown={trackCapsLock}
					onKeyUp={trackCapsLock}
					// A single space keeps `:placeholder-shown` meaningful for the label.
					placeholder=" "
					reduceMotion={reduceMotion}
					type={isPassword && isPasswordVisible ? "text" : type}
					value={field.state.value as string}
					{...input}
				/>
				<label className={FLOATING_LABEL_CLASS} htmlFor={field.name}>
					{label}
				</label>
				{isPassword ? (
					<PasswordPeek
						inputRef={inputRef}
						textScrollRef={textScrollRef}
						value={field.state.value as string}
						visible={isPasswordVisible}
					/>
				) : null}
				{isPassword ? (
					<button
						aria-controls={field.name}
						aria-label={passwordToggleLabel(isPasswordVisible)}
						aria-pressed={isPasswordVisible}
						className="absolute top-1/2 right-2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-xl text-muted-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-foreground/35 [@media(hover:hover)]:hover:text-foreground"
						onClick={() => {
							textScrollRef.current = inputRef.current?.scrollLeft ?? 0;
							setIsPasswordVisible((visible) => !visible);
						}}
						// Keeps the caret in the field, and the field at its focused size.
						onMouseDown={(event) => event.preventDefault()}
						type="button"
					>
						<PeekEye visible={isPasswordVisible} />
					</button>
				) : null}
			</div>
			<p
				aria-live="polite"
				className={cn(
					"text-center text-muted-foreground text-xs",
					isCapsLocked ? "mt-1" : "sr-only",
				)}
				id={capsHintId}
			>
				{isCapsLocked ? "Caps Lock is on" : ""}
			</p>
			{errorMessage ? (
				<AuthFieldErrors errors={field.state.meta.errors} id={errorId} />
			) : helper ? (
				<div className="mt-1 min-h-4 text-muted-foreground text-xs">
					{helper}
				</div>
			) : null}
		</div>
	);
}
