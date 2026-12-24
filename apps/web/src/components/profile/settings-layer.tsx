"use client";

import { cn } from "@still/ui/lib/utils";
import {
	usePathname,
	useSearchParams,
	useSelectedLayoutSegments,
} from "next/navigation";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";

import { NavigationLocationOverride } from "@/components/app/navigation-location-override";
import { resolveMovieDetailReturnFromPath } from "@/lib/movie-detail-return";
import { pathBehindSettings } from "@/lib/settings-overlay";

type SettingsBehind = {
	/** Settings is open over a page that is still there. */
	isOverPage: boolean;
	/** Name of that page, for the phone back button. */
	label: string;
};

const SettingsBehindContext = createContext<SettingsBehind>({
	isOverPage: false,
	label: "Home",
});

export function useSettingsBehind(): SettingsBehind {
	return useContext(SettingsBehindContext);
}

/** Last query of each page. Outside React so it survives leaving `(app)`. */
const lastSearchParams = new Map<string, URLSearchParams>();

/**
 * Holds the current page in place while Settings opens over it. Desktop dims it
 * behind the dialog; phones hide it, since Settings fills the screen there.
 */
export function SettingsLayer({
	children,
	settings,
}: {
	children: ReactNode;
	/** The `@settings` slot. */
	settings: ReactNode;
}) {
	const pathname = usePathname() ?? "";
	const searchParams = useSearchParams();
	const behindPath = pathBehindSettings(pathname, useSelectedLayoutSegments());
	const isOverPage = behindPath !== null;

	useEffect(() => {
		if (!isOverPage) lastSearchParams.set(pathname, searchParams);
	}, [isOverPage, pathname, searchParams]);

	const behindSearch = useMemo(
		() =>
			behindPath === null
				? null
				: (lastSearchParams.get(behindPath) ?? new URLSearchParams()),
		[behindPath],
	);

	useHiddenPageScroll(isOverPage);

	const behind = useMemo((): SettingsBehind => {
		if (behindPath === null) return { isOverPage: false, label: "Home" };
		const query = behindSearch?.toString();
		return {
			isOverPage: true,
			label:
				resolveMovieDetailReturnFromPath(behindPath, query ? `?${query}` : "")
					?.label ?? "Back",
		};
	}, [behindPath, behindSearch]);

	return (
		<SettingsBehindContext.Provider value={behind}>
			<div className={cn("contents", isOverPage && "max-lg:hidden")}>
				<NavigationLocationOverride
					pathname={behindPath}
					searchParams={behindSearch}
				>
					{children}
				</NavigationLocationOverride>
			</div>
			{isOverPage ? settings : null}
		</SettingsBehindContext.Provider>
	);
}

/** Phones hide the page, which loses its scroll. Put it back on return. */
function useHiddenPageScroll(isOverPage: boolean) {
	const scrollY = useRef(0);
	const wasHidden = useRef(false);

	useEffect(() => {
		if (isOverPage) return;
		const remember = () => {
			scrollY.current = window.scrollY;
		};
		remember();
		window.addEventListener("scroll", remember, { passive: true });
		return () => window.removeEventListener("scroll", remember);
	}, [isOverPage]);

	useLayoutEffect(() => {
		if (isOverPage) {
			if (window.matchMedia(SETTINGS_DIALOG_QUERY).matches) return;
			wasHidden.current = true;
			window.scrollTo({ top: 0, behavior: "instant" });
			return;
		}
		// Not in a cleanup: that runs while the page is still hidden and short.
		if (!wasHidden.current) return;
		wasHidden.current = false;
		window.scrollTo({ top: scrollY.current, behavior: "instant" });
	}, [isOverPage]);
}

/** Tailwind's `lg`: from here up Settings is a dialog, below it a page. */
export const SETTINGS_DIALOG_QUERY = "(min-width: 64rem)";
