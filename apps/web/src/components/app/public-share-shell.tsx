import { type ReactNode, Suspense } from "react";

import { appShellMainContentMinHeightStyle } from "@/components/app/app-shell";
import { CatalogSearchDialogRoot } from "@/components/home/home-sticky-search";
import { PersonFilmographyDrawerRoot } from "@/components/movie/person-filmography-drawer";
import { PreviewPlayerBar } from "@/components/music/preview-player-bar";
import { VAUL_DRAWER_WRAPPER_ATTR } from "@/lib/detail-vaul-drawer";

/**
 * Minimal chrome for signed-out film/TV/profile pages — enough structure for
 * crawlers and visitors to read real page content without the authenticated shell.
 */
export function PublicShareShell({ children }: { children: ReactNode }) {
	return (
		<div
			className="relative flex min-h-svh flex-col bg-background"
			{...{ [VAUL_DRAWER_WRAPPER_ATTR]: "" }}
		>
			<main
				id="main-content"
				className="relative z-[36] flex min-h-svh flex-1 flex-col px-2.5 pt-0 [--shell-gutter:0.625rem]"
				style={appShellMainContentMinHeightStyle}
			>
				{children}
			</main>
			{/*
			 * Cast and crew portraits call `openPersonFilmography`. That store only
			 * paints a sheet when this root is mounted. Signed-in routes get it from
			 * AppShell; share routes skip AppShell, so the click did nothing.
			 */}
			<PersonFilmographyDrawerRoot />
			{/* Album, song and artist pages play music for visitors too. */}
			<PreviewPlayerBar />
			{/*
			 * The header search bar and Ctrl+K / ⌘K only work while this is mounted.
			 * It reads the URL's search params, so it needs its own boundary.
			 */}
			<Suspense fallback={null}>
				<CatalogSearchDialogRoot />
			</Suspense>
		</div>
	);
}
