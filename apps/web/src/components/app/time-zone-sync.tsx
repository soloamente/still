"use client";

import { useEffect } from "react";

import { stillApiOrigin } from "@/lib/still-api-origin";

const STORAGE_KEY = "still:time-zone:v1";

/**
 * Sends the browser's time zone when it differs from the last one sent from
 * this device, so day-based alerts (episode night) land on the patron's own day.
 */
export function TimeZoneSync() {
	useEffect(() => {
		const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		if (!zone || localStorage.getItem(STORAGE_KEY) === zone) return;
		void fetch(`${stillApiOrigin()}/api/me/time-zone`, {
			method: "PUT",
			credentials: "include",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ timeZone: zone }),
		})
			.then((res) => {
				if (res.ok) localStorage.setItem(STORAGE_KEY, zone);
			})
			.catch(() => {
				// Retried on the next visit; alerts use UTC meanwhile.
			});
	}, []);
	return null;
}
