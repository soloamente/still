import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth/sign-in-form";
import { APP_NAME } from "@/lib/app-brand";
import { authServer } from "@/lib/auth-server";
import { fetchMeProfile, PROFILE_FETCH_FAILED } from "@/lib/fetch-me-profile";
import { patronNeedsOnboarding } from "@/lib/onboarding-gate";

export const metadata: Metadata = {
	title: "Sign in",
	description: `Sign in to ${APP_NAME} — your cinema diary and watchlist.`,
};

async function SignInPageContent({
	searchParams,
}: {
	searchParams: Promise<{ from?: string }>;
}) {
	const { from } = await searchParams;
	const redirectTo =
		typeof from === "string" && from.startsWith("/") ? from : "/home";

	// Valid session: send patrons away before client auth chrome mounts (avoids a
	// blank flash while `AuthSessionRedirect` runs in `AuthPageShell`).
	const session = await authServer();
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

	return <SignInForm redirectTo={redirectTo} />;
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
