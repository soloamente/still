import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth/sign-in-form";
import { SocialSignInButtons } from "@/components/auth/social-sign-in-buttons";
import { APP_NAME } from "@/lib/app-brand";
import { authServer } from "@/lib/auth-server";
import { fetchAuthProvidersServer } from "@/lib/fetch-auth-providers-server";
import { fetchMeProfile, PROFILE_FETCH_FAILED } from "@/lib/fetch-me-profile";
import { patronNeedsOnboarding } from "@/lib/onboarding-gate";

export const metadata: Metadata = {
	title: "Sign in",
	description: `Sign in to ${APP_NAME} — your cinema diary and watchlist.`,
};

async function SignInPageContent({
	searchParams,
}: {
	searchParams: Promise<{ from?: string; error?: string }>;
}) {
	const { from, error } = await searchParams;
	// Same-site paths only — `//host` would be an open redirect.
	const redirectTo =
		typeof from === "string" && from.startsWith("/") && !from.startsWith("//")
			? from
			: "/home";

	// Valid session: send patrons away before client auth chrome mounts (avoids a
	// blank flash while `AuthSessionRedirect` runs in `AuthPageShell`).
	const [session, providers] = await Promise.all([
		authServer(),
		fetchAuthProvidersServer(),
	]);
	if (session) {
		const profileResult = await fetchMeProfile();
		if (
			profileResult !== PROFILE_FETCH_FAILED &&
			patronNeedsOnboarding(profileResult)
		) {
			redirect("/onboarding");
		}
		redirect(redirectTo);
	}

	return (
		<div className="mx-auto w-full min-w-0 max-w-sm space-y-3">
			<SocialSignInButtons
				errorCode={error}
				mode="sign-in"
				providers={providers}
				redirectTo={redirectTo}
			/>
			<SignInForm redirectTo={redirectTo} />
		</div>
	);
}

/** Cache Components: session / params are request data — stream them under `<Suspense>`. */
export default function SignInPage(
	props: Parameters<typeof SignInPageContent>[0],
) {
	return (
		<Suspense fallback={null}>
			<SignInPageContent {...props} />
		</Suspense>
	);
}
