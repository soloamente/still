"use client";

import { useEffect } from "react";

import { useCinematicAudio } from "@/components/cinema/sound-provider";
import { shouldNotifyBadgeAward } from "@/lib/badge-prestige";
import { startVisiblePoll } from "@/lib/document-visibility";
import { fetchBadgesRecent } from "@/lib/still-api-fetch";
import { toast } from "@/lib/toast";

/** One toast however many badges arrive together. */
function announceBadges(
	badges: readonly { name: string; description: string | null }[],
): void {
	const [first] = badges;
	if (!first) return;
	if (badges.length === 1) {
		toast.success(`Badge unlocked: ${first.name}`, {
			description: first.description ?? undefined,
		});
		return;
	}
	toast.success(`${badges.length} badges unlocked`, {
		description: badges.map((badge) => badge.name).join(", "),
	});
}

/**
 * Polls /badges/me/recent every minute and fires a toast whenever the
 * server hands us a newly-awarded badge. Cheap (single small query)
 * and gives the user the same "you got something!" feedback Letterboxd
 * lacks. Mounted from `AppPatronAudioScope` in `(app)/layout`.
 */
export function BadgeWatcher() {
	const { play } = useCinematicAudio();

	useEffect(() => {
		let cancelled = false;
		let since = new Date().toISOString();

		async function poll() {
			try {
				const res = await fetchBadgesRecent(since);
				if (cancelled || res.error || !Array.isArray(res.data)) return;
				const rows = res.data as {
					badge: {
						id: string;
						name: string;
						description: string | null;
						category: string | null;
						tier: string;
						points: number;
					} | null;
					userBadge: { awardedAt: string };
				}[];
				const unlocked: { name: string; description: string | null }[] = [];
				for (const row of rows) {
					if (!row.badge) continue;
					if (
						!shouldNotifyBadgeAward({
							id: row.badge.id,
							category: row.badge.category,
							tier: row.badge.tier,
							points: row.badge.points,
						})
					) {
						since = row.userBadge.awardedAt;
						continue;
					}
					unlocked.push(row.badge);
					since = row.userBadge.awardedAt;
				}
				if (unlocked.length === 0) return;
				announceBadges(unlocked);
				void play("curtain-rise", { category: "feedback" }).catch(
					() => undefined,
				);
			} catch {
				// Silent — we'll just retry next tick.
			}
		}

		// Skips hidden tabs; a badge earned meanwhile toasts on return.
		const stopPoll = startVisiblePoll(() => void poll(), 120_000);
		return () => {
			cancelled = true;
			stopPoll();
		};
	}, [play]);

	return null;
}
