"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import {
	CINEMA_CARD_MATERIALS,
	type CinemaCardData,
} from "@/lib/cinema-card/levels";
import {
	type CinemaCardUpgrade,
	FILM_LOGGED_EVENT,
	findCinemaCardUpgrade,
	markLevelAnnounced,
	readAnnouncedLevel,
} from "@/lib/cinema-card/upgrade";
import { fetchMyCinemaCard } from "@/lib/still-api-fetch";
import { toast } from "@/lib/toast";

const CinemaCardViewer = dynamic(
	() =>
		import("@/components/gamification/cinema-card/cinema-card-viewer").then(
			(module) => module.CinemaCardViewer,
		),
	{ ssr: false },
);

interface Announced {
	card: CinemaCardData;
	handle: string;
	upgrade: CinemaCardUpgrade;
}

/** After each film logged, says when it upgraded the cinema card and offers to show it. */
export function CinemaCardUpgradeWatcher() {
	const [announced, setAnnounced] = useState<Announced | null>(null);
	const [open, setOpen] = useState(false);

	useEffect(() => {
		const controller = new AbortController();

		async function check() {
			try {
				const card = await fetchMyCinemaCard(controller.signal);
				if (!card?.handle) return;
				const { handle } = card;
				const upgrade = findCinemaCardUpgrade(card, readAnnouncedLevel(handle));
				markLevelAnnounced(handle, card);
				if (!upgrade) return;
				setAnnounced({ card, handle, upgrade });
				toast.success(
					upgrade.from
						? `Your cinema card is now ${CINEMA_CARD_MATERIALS[upgrade.to].name}`
						: "You got your cinema ticket",
					{
						action: {
							label: upgrade.from ? "See card" : "See ticket",
							onClick: () => setOpen(true),
						},
					},
				);
			} catch (error) {
				if (controller.signal.aborted) return;
				// The film is saved; the next one checks again.
				console.error("[cinema-card] upgrade check failed", error);
			}
		}

		const onFilmLogged = () => void check();
		window.addEventListener(FILM_LOGGED_EVENT, onFilmLogged);
		return () => {
			controller.abort();
			window.removeEventListener(FILM_LOGGED_EVENT, onFilmLogged);
		};
	}, []);

	if (!announced) return null;
	return (
		<CinemaCardViewer
			open={open}
			onOpenChange={setOpen}
			card={announced.card}
			handle={announced.handle}
			upgradedFrom={announced.upgrade.from}
		/>
	);
}
