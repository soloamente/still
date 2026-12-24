import { Agentation } from "agentation";
import { InspectKit } from "inspectkit";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import type { ReactNode } from "react";
import "pasito/styles.css";
import { Fraunces, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";

import "../index.css";
import "../signature-effects.css";
import "../music.css";
import { ThemeFlashGuardScript } from "@/components/app/theme-flash-guard-script";
import Providers from "@/components/providers";
import {
	APP_METADATA_DEFAULT_TITLE,
	APP_METADATA_DESCRIPTION,
	APP_METADATA_TITLE_TEMPLATE,
	APP_NAME,
} from "@/lib/app-brand";
import { HOISTABLE_REMOVE_GUARD_SOURCE } from "@/lib/hoistable-remove-guard";
import {
	OG_DEFAULT_PATH,
	ogImageMetadataFields,
} from "@/lib/og/og-image-metadata";
import { getSiteOrigin } from "@/lib/site-origin";

/**
 * UI sans: **Allo** from the `allo-font` package, loaded with next/font/local (preload +
 * size-matched fallback) → `--font-allo` → `font-sans` in `globals.css`.
 * `AlloVariableFriendly` (246 KB, roundness fixed at 50) instead of `AlloVariable`
 * (448 KB, adjustable `ROND`) to keep first paint light; swap the file to unlock roundness.
 * Display headlines stay on **Fraunces** via `font-display`.
 */
const allo = localFont({
	src: "../../node_modules/allo-font/fonts/webfonts/AlloVariableFriendly.woff2",
	variable: "--font-allo",
	weight: "100 900",
	style: "normal",
	display: "swap",
	adjustFontFallback: "Arial",
});

const fraunces = Fraunces({
	variable: "--font-fraunces",
	subsets: ["latin"],
	display: "swap",
	// Variable font: full wght range is included by default. We opt into the
	// optical-size axis so headlines pick up the display cut (looser tracking,
	// sharper terminals) and small captions stay readable.
	axes: ["opsz"],
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
	display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
	const requestHeaders = await headers();

	return {
		// Resolve `/og/*` and other relative metadata against the web host serving this page.
		metadataBase: new URL(getSiteOrigin(requestHeaders)),
		title: {
			default: APP_METADATA_DEFAULT_TITLE,
			template: APP_METADATA_TITLE_TEMPLATE,
		},
		description: APP_METADATA_DESCRIPTION,
		applicationName: APP_NAME,
		openGraph: {
			type: "website",
			locale: "en_US",
			siteName: APP_NAME,
			title: APP_METADATA_DEFAULT_TITLE,
			description: APP_METADATA_DESCRIPTION,
			...ogImageMetadataFields(OG_DEFAULT_PATH).openGraph,
		},
		twitter: {
			card: "summary_large_image",
			title: APP_METADATA_DEFAULT_TITLE,
			description: APP_METADATA_DESCRIPTION,
			...ogImageMetadataFields(OG_DEFAULT_PATH).twitter,
		},
	};
}

export const viewport: Viewport = {
	// Extend the page canvas under the notch / home indicator on iOS Safari.
	viewportFit: "cover",
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#f2f2f2" },
		{ media: "(prefers-color-scheme: dark)", color: "#09090a" },
	],
};

/**
 * Root shell: fonts and palette classes on `<html>` (synced client-side after hydrate).
 */
export default function RootLayout({
	children,
}: Readonly<{
	children: ReactNode;
}>) {
	/* next/font puts `--font-allo` on whichever node gets `variable`; it must live on
	 * `<html>` so :root rules like `font-family: var(--font-sans)` resolve it (body-only
	 * vars are invisible to `html`, which broke the stack → Times New Roman fallbacks). */
	const htmlFontClass = `${allo.variable} ${allo.className} ${geistMono.variable} ${fraunces.variable}`;

	return (
		<html lang="en" suppressHydrationWarning>
			<body className="bg-background text-foreground antialiased">
				{/* Before hydration: React 19 throws if a hoisted head tag was already detached. */}
				<Script
					id="sense-hoistable-remove-guard"
					strategy="beforeInteractive"
					// biome-ignore lint/security/noDangerouslySetInnerHtml: fixed guard, no user input
					dangerouslySetInnerHTML={{ __html: HOISTABLE_REMOVE_GUARD_SOURCE }}
				/>
				<ThemeFlashGuardScript />
				<Providers htmlFontClass={htmlFontClass}>{children}</Providers>
				{process.env.NODE_ENV === "development" ? (
					<>
						<Agentation />
						{/* Figma-style measure / rulers / grids. Bottom-left FAB; Alt to measure. */}
						<InspectKit
							grids={[
								{ type: "columns", count: 12, gutter: 24, margin: 64 },
								{ type: "baseline", size: 8 },
							]}
							lint={{ base: 8, allow: [4] }}
						/>
					</>
				) : null}
			</body>
		</html>
	);
}
