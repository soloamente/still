"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
	readSentEmailCode,
	writeSentEmailCode,
} from "@/lib/confirm-email-code";
import { errorCopy } from "@/lib/error-copy";
import type { OnboardingActions } from "@/lib/onboarding-actions";
import { resendSecondsLeft } from "@/lib/sign-in-code";

type CodeActions = Pick<OnboardingActions, "sendEmailCode" | "confirmEmail">;

/** Sends the code when the step opens, and checks what is typed. */
export function useEmailCode({
	accountEmail,
	actions,
	onConfirmed,
}: {
	accountEmail: string;
	actions: CodeActions;
	onConfirmed: () => void;
}) {
	const [email, setEmail] = useState(accountEmail);
	const [code, setCode] = useState("");
	const [sentAt, setSentAt] = useState<number | null>(null);
	const [now, setNow] = useState(0);
	const [isSending, setIsSending] = useState(false);
	const [isChecking, setIsChecking] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const secondsLeft = resendSecondsLeft(sentAt, now);

	useEffect(() => {
		if (secondsLeft <= 0) return;
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, [secondsLeft]);

	/** True when the code went out. */
	const send = useCallback(
		async (to: string): Promise<boolean> => {
			const startedAt = Date.now();
			setIsSending(true);
			setError(null);
			// Written first, so opening the step twice sends one email.
			writeSentEmailCode(sessionStorage, {
				account: accountEmail,
				email: to,
				sentAt: startedAt,
			});
			try {
				await actions.sendEmailCode({
					email: to,
					isNewAddress: to !== accountEmail,
				});
				setEmail(to);
				setCode("");
				setSentAt(startedAt);
				setNow(Date.now());
				return true;
			} catch (cause) {
				writeSentEmailCode(sessionStorage, null);
				setError(errorCopy(cause, "Couldn't send the code. Try again."));
				return false;
			} finally {
				setIsSending(false);
			}
		},
		[accountEmail, actions],
	);

	const sendRef = useRef(send);
	sendRef.current = send;
	useEffect(() => {
		const sent = readSentEmailCode(sessionStorage, accountEmail, Date.now());
		if (!sent) {
			void sendRef.current(accountEmail);
			return;
		}
		setEmail(sent.email);
		setSentAt(sent.sentAt);
		setNow(Date.now());
	}, [accountEmail]);

	async function check(typed: string) {
		if (isChecking) return;
		setIsChecking(true);
		setError(null);
		try {
			await actions.confirmEmail({
				email,
				code: typed,
				isNewAddress: email !== accountEmail,
			});
			writeSentEmailCode(sessionStorage, null);
			onConfirmed();
		} catch (cause) {
			setCode("");
			setError(errorCopy(cause, "Couldn't check that code. Try again."));
		} finally {
			setIsChecking(false);
		}
	}

	return {
		email,
		code,
		setCode: (next: string) => {
			setCode(next);
			if (next) setError(null);
		},
		error,
		clearError: () => setError(null),
		secondsLeft,
		isSending,
		isChecking,
		send,
		check,
	};
}
