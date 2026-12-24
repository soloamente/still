"use client";

import { Suspense } from "react";
import { RootHtmlClassSync } from "@/components/app/root-html-class-sync";
import { RootHtmlFontClassProvider } from "@/components/app/root-html-font-class-context";
import { SenseToaster } from "@/components/app/sense-toaster";
import { SiteTrafficBeacon } from "@/components/app/site-traffic-beacon";
import { LenisProvider } from "@/components/lenis-provider";
import { ReferralRefUrlListener } from "@/components/referrals/referral-ref-url-listener";
import { PageWaveHost } from "@/components/ui/sense-distortion-wave";
import {
	APP_THEME_CLASS_ADAPTIVE,
	APP_THEME_CLASS_EMBER,
	APP_THEME_CLASS_LOBBY_LIGHT,
	APP_THEME_CLASS_MIDNIGHT,
	APP_THEME_CLASS_NOIR,
	APP_THEME_CLASS_THEATER,
	STILL_APP_THEME_STORAGE_KEY,
} from "@/lib/app-themes";
// Loaded here so it hears Back before the Next router does.
import "@/lib/back-guard";

import { TooltipProvider } from "@still/ui/components/tooltip";
import { ThemeProvider } from "./theme-provider";

/**
 * Named palettes default to **Calm** (`theme-theater`). System maps OS light →
 * **Lucid** and OS dark → **Calm**. `disableTransitionOnChange` avoids token flash.
 */
export default function Providers({
	children,
	htmlFontClass,
}: {
	children: React.ReactNode;
	/** next/font variable classes — must be merged onto `<html>` with palette classes. */
	htmlFontClass: string;
}) {
	return (
		<RootHtmlFontClassProvider fontClass={htmlFontClass}>
			<ThemeProvider
				attribute="class"
				defaultTheme={APP_THEME_CLASS_THEATER}
				storageKey={STILL_APP_THEME_STORAGE_KEY}
				themes={[
					APP_THEME_CLASS_THEATER,
					APP_THEME_CLASS_LOBBY_LIGHT,
					APP_THEME_CLASS_NOIR,
					APP_THEME_CLASS_EMBER,
					APP_THEME_CLASS_MIDNIGHT,
					APP_THEME_CLASS_ADAPTIVE,
					"system",
				]}
				value={{
					light: APP_THEME_CLASS_LOBBY_LIGHT,
					dark: APP_THEME_CLASS_THEATER,
					/* next-themes only removes `Object.values(value)` — include every palette class. */
					[APP_THEME_CLASS_THEATER]: APP_THEME_CLASS_THEATER,
					[APP_THEME_CLASS_LOBBY_LIGHT]: APP_THEME_CLASS_LOBBY_LIGHT,
					[APP_THEME_CLASS_NOIR]: APP_THEME_CLASS_NOIR,
					[APP_THEME_CLASS_EMBER]: APP_THEME_CLASS_EMBER,
					[APP_THEME_CLASS_MIDNIGHT]: APP_THEME_CLASS_MIDNIGHT,
					[APP_THEME_CLASS_ADAPTIVE]: APP_THEME_CLASS_ADAPTIVE,
				}}
				enableSystem
				disableTransitionOnChange
			>
				{/* Lenis: opt-in smooth wheel via Settings; native scroll by default. */}
				<TooltipProvider>
					<LenisProvider>
						<Suspense fallback={null}>
							<ReferralRefUrlListener />
						</Suspense>
						<RootHtmlClassSync />
						{/* `usePathname()` reads the dynamic route — keep it out of the static shell. */}
						<Suspense fallback={null}>
							<SiteTrafficBeacon />
						</Suspense>
						<PageWaveHost />
						{children}
					</LenisProvider>
					<SenseToaster />
				</TooltipProvider>
			</ThemeProvider>
		</RootHtmlFontClassProvider>
	);
}
