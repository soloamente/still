"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { stillApiOrigin } from "@/lib/still-api-origin";

const SESSION_FLAG_KEY = "still:traffic-session:v1";

type TrafficDevice = "mobile" | "tablet" | "desktop";

function deviceClass(): TrafficDevice {
	if (window.matchMedia("(max-width: 767px)").matches) return "mobile";
	if (window.matchMedia("(max-width: 1023px), (pointer: coarse)").matches) {
		return "tablet";
	}
	return "desktop";
}

/** Do Not Track and Global Privacy Control switch the beacon off entirely. */
function visitorOptedOut(): boolean {
	const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
	return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

/** First view in this tab: a tab-scoped flag, never a cookie or an id. */
function consumeNewSessionFlag(): boolean {
	try {
		if (sessionStorage.getItem(SESSION_FLAG_KEY)) return false;
		sessionStorage.setItem(SESSION_FLAG_KEY, "1");
		return true;
	} catch {
		return false;
	}
}

/**
 * Sends one cookieless page view per route change to `POST /api/analytics/view`
 * for the staff dashboard. The server keeps only per-day aggregate counters
 * (route pattern, referrer host, device class) — no user id, IP or cookie.
 */
export function SiteTrafficBeacon() {
	const pathname = usePathname();
	const lastPathRef = useRef<string | null>(null);

	useEffect(() => {
		if (!pathname || pathname === lastPathRef.current) return;
		const isFirstView = lastPathRef.current === null;
		lastPathRef.current = pathname;
		if (visitorOptedOut()) return;
		const body = JSON.stringify({
			path: pathname,
			referrer: isFirstView ? document.referrer || undefined : undefined,
			device: deviceClass(),
			isNewSession: consumeNewSessionFlag(),
		});
		void fetch(`${stillApiOrigin()}/api/analytics/view`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			credentials: "include",
			keepalive: true,
			body,
		}).catch(() => {
			// Analytics must never surface an error to the patron.
		});
	}, [pathname]);

	return null;
}
