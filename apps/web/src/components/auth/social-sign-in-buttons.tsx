"use client";

import { cn } from "@still/ui/lib/utils";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useOptionalAuthLegalDrawer } from "@/components/auth/auth-legal-drawer";
import { AuthServerError } from "@/components/auth/auth-motion-field";
import { SocialProviderIcon } from "@/components/auth/social-provider-icon";
import { HoverHint } from "@/components/ui/hover-hint";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";
import {
	type SocialProviderId,
	socialProviderLabel,
	socialProvidersForMode,
	socialSignInErrorMessage,
	splitSocialProviders,
	steamSignInHref,
} from "@/lib/social-sign-in";

type AuthMode = "sign-in" | "sign-up";

type SocialSignInButtonsProps = {
	providers: SocialProviderId[];
	mode: AuthMode;
	/** Where existing patrons land after sign-in (`?from=` or /home). */
	redirectTo: string;
	/** Better Auth `?error=` code from a failed OAuth round trip. */
	errorCode?: string;
};

const NEW_ACCOUNT_PATH = "/onboarding";

const SOCIAL_BUTTON_CLASS =
	"relative flex h-11 cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-input font-medium text-foreground text-sm outline-none transition-[background-color,transform] duration-200 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60 [@media(hover:hover)]:hover:bg-input/70";

function LastUsedPill() {
	return (
		<span
			aria-hidden
			className="absolute right-3 rounded-full bg-foreground/10 px-2 py-0.5 font-medium text-[11px] text-muted-foreground"
		>
			Last used
		</span>
	);
}

function LegalLink({
	policy,
	children,
}: {
	policy: "terms" | "privacy";
	children: string;
}) {
	const legalDrawer = useOptionalAuthLegalDrawer();
	const className =
		"text-foreground underline-offset-4 [@media(hover:hover)]:hover:underline";
	if (legalDrawer) {
		return (
			<button
				className={className}
				onClick={() => legalDrawer.openPolicy(policy)}
				type="button"
			>
				{children}
			</button>
		);
	}
	return (
		<Link className={className} href={`/${policy}`}>
			{children}
		</Link>
	);
}

/**
 * "Continue with …" buttons for every configured provider, plus the "or" divider
 * above the email form. Renders nothing when no provider is configured.
 */
export function SocialSignInButtons({
	providers,
	mode,
	redirectTo,
	errorCode,
}: SocialSignInButtonsProps) {
	const [pendingProvider, setPendingProvider] =
		useState<SocialProviderId | null>(null);
	const [error, setError] = useState(() => socialSignInErrorMessage(errorCode));
	// Cookie read — client only, so the server render never disagrees.
	const [lastUsed, setLastUsed] = useState<string | null>(null);

	useEffect(() => {
		setLastUsed(authClient.getLastUsedLoginMethod());
	}, []);

	const visibleProviders = socialProvidersForMode(providers, mode);
	if (visibleProviders.length === 0) return null;

	const { primary, secondary } = splitSocialProviders(visibleProviders);

	const handleContinue = async (provider: SocialProviderId) => {
		setError(null);
		setPendingProvider(provider);
		if (provider === "steam") {
			// Custom endpoint: the server sets a state cookie, then redirects to Steam.
			window.location.assign(steamSignInHref(redirectTo));
			return;
		}
		const origin = window.location.origin;
		const { error: signInError } = await authClient.signIn.social({
			provider,
			callbackURL: `${origin}${redirectTo}`,
			newUserCallbackURL: `${origin}${NEW_ACCOUNT_PATH}`,
			errorCallbackURL: `${origin}/${mode}`,
		});
		// Success leaves the page for the provider; only failures land here.
		if (signInError) {
			setError(socialSignInErrorMessage(signInError.code ?? "unknown"));
			setPendingProvider(null);
		}
	};

	const accessibleName = (provider: SocialProviderId) =>
		`Continue with ${socialProviderLabel(provider)}${lastUsed === provider ? ", last used" : ""}`;

	return (
		<div className="space-y-3">
			<div className="space-y-2">
				{primary.map((provider) => (
					<button
						aria-label={accessibleName(provider)}
						className={cn(SOCIAL_BUTTON_CLASS, "w-full")}
						disabled={pendingProvider !== null}
						key={provider}
						onClick={() => handleContinue(provider)}
						type="button"
					>
						{pendingProvider === provider ? (
							<Spinner aria-hidden size={16} />
						) : (
							<SocialProviderIcon
								className="size-4.5 shrink-0"
								provider={provider}
							/>
						)}
						<span>Continue with {socialProviderLabel(provider)}</span>
						{lastUsed === provider ? <LastUsedPill /> : null}
					</button>
				))}
			</div>

			{secondary.length > 0 ? (
				<div className="grid auto-cols-fr grid-flow-col gap-2">
					{secondary.map((provider) => (
						<HoverHint
							key={provider}
							label={`Continue with ${socialProviderLabel(provider)}`}
						>
							<button
								aria-label={accessibleName(provider)}
								className={SOCIAL_BUTTON_CLASS}
								disabled={pendingProvider !== null}
								onClick={() => handleContinue(provider)}
								type="button"
							>
								{pendingProvider === provider ? (
									<Spinner aria-hidden size={16} />
								) : (
									<SocialProviderIcon
										className="size-4.5"
										provider={provider}
									/>
								)}
								{lastUsed === provider ? (
									<span
										aria-hidden
										className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-foreground/60"
									/>
								) : null}
							</button>
						</HoverHint>
					))}
				</div>
			) : null}

			<p aria-live="polite" className="sr-only">
				{pendingProvider
					? `Opening ${socialProviderLabel(pendingProvider)}…`
					: ""}
			</p>

			<AuthServerError message={error} />

			{mode === "sign-up" ? (
				<p className="text-pretty text-center text-muted-foreground text-xs leading-snug">
					By continuing you agree to the{" "}
					<LegalLink policy="terms">Terms</LegalLink> and{" "}
					<LegalLink policy="privacy">Privacy Policy</LegalLink>.
				</p>
			) : null}

			<div className="flex items-center gap-3 py-1 text-muted-foreground text-xs">
				<span aria-hidden className="h-px flex-1 bg-foreground/10" />
				<span>
					or {mode === "sign-up" ? "sign up" : "sign in"} with email
					{lastUsed === "email" ? " · last used" : ""}
				</span>
				<span aria-hidden className="h-px flex-1 bg-foreground/10" />
			</div>
		</div>
	);
}
