"use client";

import { useLenis } from "lenis/react";
import { usePathname, useRouter } from "next/navigation";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useEffectEvent,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";

import { MeAccountBarActionsProvider } from "@/components/profile/me-account-bar-actions-context";
import { MeAccountSaveBar } from "@/components/profile/me-account-save-bar";
import {
	MeAccountSessionProvider,
	useMeAccountSession,
} from "@/components/profile/me-account-session-context";
import { MeAccountShell } from "@/components/profile/me-account-shell";
import { SettingsDialog } from "@/components/profile/settings-dialog";
import {
	SETTINGS_DIALOG_QUERY,
	useSettingsBehind,
} from "@/components/profile/settings-layer";
import { SettingsLoading } from "@/components/profile/settings-loading";
import { SettingsSurfaceContext } from "@/components/profile/settings-surface-context";
import { setBackGuard } from "@/lib/back-guard";
import { ME_ACCOUNT_SETTINGS_HOME_HREF } from "@/lib/me-account-nav";
import { isMeSettingsPath } from "@/lib/movie-detail-return";
import { scrollDocumentToTop } from "@/lib/scroll-document-to-top";
import {
	readSettingsDepth,
	settingsHistoryState,
} from "@/lib/settings-overlay";

function subscribeToDialogQuery(listener: () => void): () => void {
	const query = window.matchMedia(SETTINGS_DIALOG_QUERY);
	query.addEventListener("change", listener);
	return () => query.removeEventListener("change", listener);
}

/** `null` until the browser says how wide it is. */
function useIsDialog(): boolean | null {
	return useSyncExternalStore<boolean | null>(
		subscribeToDialogQuery,
		() => window.matchMedia(SETTINGS_DIALOG_QUERY).matches,
		() => null,
	);
}

/**
 * Settings, wherever it was opened from: a dialog over the page on desktop, a
 * page of its own on phones. `pageBehind` is for a direct load, when there is
 * no page yet for the dialog to sit on.
 */
export function SettingsSurface({
	children,
	pageBehind = null,
}: {
	children: ReactNode;
	pageBehind?: ReactNode;
}) {
	const isDialog = useIsDialog();
	return (
		<MeAccountSessionProvider>
			<MeAccountBarActionsProvider>
				{isDialog === false ? null : (
					<div className="hidden lg:contents">{pageBehind}</div>
				)}
				<SettingsSurfaceBody isDialog={isDialog}>
					{children}
				</SettingsSurfaceBody>
			</MeAccountBarActionsProvider>
		</MeAccountSessionProvider>
	);
}

function SettingsSurfaceBody({
	children,
	isDialog,
}: {
	children: ReactNode;
	isDialog: boolean | null;
}) {
	const router = useRouter();
	const lenis = useLenis();
	const { isOverPage } = useSettingsBehind();
	const { anyUnsaved, requestLeave } = useMeAccountSession();
	const scrollRef = useRef<HTMLDivElement>(null);
	const [nudges, setNudges] = useState(0);
	const nudge = useCallback(() => setNudges((count) => count + 1), []);

	/** Settings entries in browser history above the first one. */
	const depth = useRef(0);
	/** A refused Back is on its way forward again. */
	const isReturning = useRef(false);
	const pathname = usePathname() ?? "";

	const leave = useCallback(() => {
		if (isOverPage) window.history.go(-(depth.current + 1));
		else router.replace("/home");
	}, [isOverPage, router]);

	const openSection = useCallback(
		(href: string) => {
			if (href === window.location.pathname) return;
			if (isDialog) {
				// One entry for all of Settings, so Back always closes it.
				window.history.replaceState(
					settingsHistoryState(depth.current),
					"",
					href,
				);
				return;
			}
			depth.current += 1;
			window.history.pushState(settingsHistoryState(depth.current), "", href);
		},
		[isDialog],
	);

	const backToList = useCallback(() => {
		if (depth.current > 0) window.history.back();
		else {
			window.history.replaceState(
				settingsHistoryState(0),
				"",
				ME_ACCOUNT_SETTINGS_HOME_HREF,
			);
		}
	}, []);

	const onPopState = useEffectEvent((event: PopStateEvent) => {
		if (isReturning.current) {
			// The router never saw the Back, so the way forward would confuse it.
			isReturning.current = false;
			event.stopImmediatePropagation();
			return;
		}
		if (isMeSettingsPath(window.location.pathname)) {
			depth.current = readSettingsDepth(event.state);
			return;
		}
		if (!anyUnsaved()) return;
		// Back would drop unsaved work: undo it before the router sees it.
		event.stopImmediatePropagation();
		isReturning.current = true;
		window.history.go(depth.current + 1);
		if (isDialog) nudge();
		else requestLeave(leave);
	});
	useEffect(() => {
		depth.current = readSettingsDepth(window.history.state);
		return setBackGuard((event) => onPopState(event));
	}, []);

	const scrollToTop = useCallback(() => {
		if (isDialog) scrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
		else scrollDocumentToTop({ lenis });
	}, [isDialog, lenis]);

	const surface = useMemo(
		() => ({ isDialog: Boolean(isDialog), openSection, scrollToTop }),
		[isDialog, openSection, scrollToTop],
	);

	if (!isMeSettingsPath(pathname)) return null;
	return (
		<SettingsSurfaceContext.Provider value={surface}>
			{isDialog ? (
				<SettingsDialog
					scrollRef={scrollRef}
					nudges={nudges}
					onNudge={nudge}
					onClosed={leave}
				>
					{children}
				</SettingsDialog>
			) : (
				<div className="flex min-h-0 flex-1 flex-col lg:hidden">
					<MeAccountShell
						onBack={backToList}
						onLeave={() => requestLeave(leave)}
					>
						{isDialog === null ? <SettingsLoading /> : children}
					</MeAccountShell>
					<MeAccountSaveBar />
				</div>
			)}
		</SettingsSurfaceContext.Provider>
	);
}
