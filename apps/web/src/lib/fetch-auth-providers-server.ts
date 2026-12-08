import { apiUpstreamOrigin } from "@/lib/api-upstream-origin";
import {
	parseSocialProviderIds,
	type SocialProviderId,
} from "@/lib/social-sign-in";

/**
 * Enabled social sign-in providers for /sign-in and /sign-up, fetched on the
 * server so the buttons paint with the form (no pop-in). Any failure → no
 * buttons: email sign-in still works.
 */
export async function fetchAuthProvidersServer(): Promise<SocialProviderId[]> {
	try {
		const response = await fetch(`${apiUpstreamOrigin()}/api/auth-providers`);
		if (!response.ok) return [];
		return parseSocialProviderIds(await response.json());
	} catch (error) {
		console.error("[auth-providers] fetch failed", error);
		return [];
	}
}
