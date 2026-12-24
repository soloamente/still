import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { PendingReferralCapture } from "@/components/auth/pending-referral-capture";
import { OnboardingFlow } from "@/components/onboarding/flow/onboarding-flow";
import { authServer } from "@/lib/auth-server";
import type { OnboardingGateProfile } from "@/lib/onboarding-gate";
import { patronNeedsOnboarding } from "@/lib/onboarding-gate";
import { serverApi } from "@/lib/server-api";

export const metadata: Metadata = { title: "Welcome" };

type OnboardingPageProfile = NonNullable<OnboardingGateProfile> & {
	displayName?: string | null;
	isPro?: boolean | null;
};

async function OnboardingPageContent() {
	const session = await authServer({ fresh: true });
	if (!session) redirect("/sign-in");

	const api = await serverApi();
	let profile: OnboardingPageProfile | null = null;
	let profileFetchFailed = false;
	try {
		const profileRes = await api.api.profiles.me.get();
		if (profileRes.error) {
			profileFetchFailed = true;
		} else {
			profile = (profileRes.data as OnboardingPageProfile | undefined) ?? null;
		}
	} catch {
		profileFetchFailed = true;
	}

	// Finished onboarding (or legacy grandfather) → home.
	if (!profileFetchFailed && profile && !patronNeedsOnboarding(profile)) {
		redirect("/home");
	}

	return (
		<>
			<PendingReferralCapture />
			<OnboardingFlow
				account={{
					userId: session.user.id,
					email: session.user.email ?? "",
					isEmailVerified: session.user.emailVerified === true,
					accountName: session.user.name ?? null,
					profileName: profile?.displayName ?? null,
					handle: profile?.handle ?? "",
					imageUrl: session.user.image ?? null,
					isPro: Boolean(profile?.isPro),
				}}
			/>
		</>
	);
}

/** Cache Components: session / params are request data — stream them under `<Suspense>`. */
export default function OnboardingPage() {
	return (
		<Suspense fallback={<div className="min-h-svh bg-background" />}>
			<OnboardingPageContent />
		</Suspense>
	);
}
