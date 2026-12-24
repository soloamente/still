"use client";

import { useServerInsertedHTML } from "next/navigation";

import { buildLandingIntroGateScript } from "./landing-intro";

/**
 * Runs before the hero paints: on a repeat visit it marks `<html>` so the
 * intro classes collapse to `animation: none`; on the first visit it records
 * the flag and lets the animation play. Storage errors (private mode) just
 * mean the intro plays again — harmless.
 *
 * Streamed with the SSR HTML (React 19 forbids hydrating `<script>` nodes in
 * the client tree — same pattern as `ThemeFlashGuardScript`).
 */
export function LandingIntroGate() {
	useServerInsertedHTML(() => (
		<script
			id="still-landing-intro-gate"
			// biome-ignore lint/security/noDangerouslySetInnerHtml: fixed bootstrap, no user input
			dangerouslySetInnerHTML={{ __html: buildLandingIntroGateScript() }}
		/>
	));
	return null;
}
