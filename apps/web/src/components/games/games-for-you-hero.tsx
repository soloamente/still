"use client";

import { BookmarkGlyph18 } from "@still/ui/icons/nucleo-ui/BookmarkGlyph18";
import { CircleCheckGlyph18 } from "@still/ui/icons/nucleo-ui/CircleCheckGlyph18";
import { GamepadGlyph18 } from "@still/ui/icons/nucleo-ui/GamepadGlyph18";
import { ThumbsDownGlyph18 } from "@still/ui/icons/nucleo-ui/ThumbsDownGlyph18";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useGameQuickLog } from "@/components/games/game-quick-log-sheet";
import { SuggestionBleed } from "@/components/home/suggestion-bleed";
import { SuggestionCardButtons } from "@/components/home/suggestion-card-buttons";
import { SuggestionCards } from "@/components/home/suggestion-cards";
import { SuggestionCardsSkeleton } from "@/components/home/suggestion-cards-skeleton";
import { SuggestionReasonEyebrow } from "@/components/home/suggestion-eyebrow";
import { pickHeroSteamVideo } from "@/lib/game-hero-clips";
import {
	fetchGameHeroDetail,
	fetchGameHeroMedia,
	type GameForYouPick,
	type LoadState,
} from "@/lib/games-for-you-client";
import {
	readGamesForYouDismissed,
	rememberGamesForYouDismissed,
} from "@/lib/games-for-you-dismissed";
import { neighbourAfterRemoval } from "@/lib/hero-card-order";
import { igdbCardArt } from "@/lib/igdb-image-url";
import { announceSavedFlight } from "@/lib/saved-flight";
import { stillApiOrigin } from "@/lib/still-api-origin";
import {
	nearbySuggestionIds,
	type SuggestionItem,
} from "@/lib/suggestion-item";
import { gameReasonTitles } from "@/lib/suggestion-reason";
import { toast } from "@/lib/toast";
import { useHeroCardOrder } from "@/lib/use-hero-card-order";
import { useLoadedById } from "@/lib/use-loaded-by-id";

/**
 * Games picked for the patron, as the same row of wide cards as `/home`. The
 * centred game plays its Steam video. Also tops Saved, on Wishlist.
 */
export function GamesForYouHero({
	state,
}: {
	state: LoadState<GameForYouPick[]>;
}) {
	// Games handed back this visit (played, wishlisted) plus "not interested" on this device.
	const [hiddenIds, setHiddenIds] = useState<ReadonlySet<number>>(() =>
		readGamesForYouDismissed(),
	);

	if (state.status === "loading") {
		return (
			<SuggestionBleed>
				<SuggestionCardsSkeleton label="Loading games picked for you" />
			</SuggestionBleed>
		);
	}
	if (state.status === "error") return null;
	const picks = state.data.filter((pick) => !hiddenIds.has(pick.igdbId));
	if (picks.length === 0) return null;
	return (
		<SuggestionBleed>
			<GamesForYouRow
				picks={picks}
				todayId={state.data[0]?.igdbId ?? null}
				onHide={(id) => setHiddenIds((prev) => new Set([...prev, id]))}
			/>
		</SuggestionBleed>
	);
}

function GamesForYouRow({
	picks,
	todayId,
	onHide,
}: {
	/** At least one. */
	picks: readonly GameForYouPick[];
	todayId: number | null;
	onHide: (igdbId: number) => void;
}) {
	const router = useRouter();
	const openGameQuickLog = useGameQuickLog((s) => s.open);
	const [chosenId, setChosenId] = useState<number | null>(null);
	const [patronMoved, setPatronMoved] = useState(false);
	const [busyId, setBusyId] = useState<number | null>(null);

	const ids = picks.map((pick) => pick.igdbId);
	const activeId =
		chosenId != null && ids.includes(chosenId) ? chosenId : (ids[0] ?? 0);
	const order = useHeroCardOrder({ ids, activeId, patronMoved });
	const pickById = useMemo(
		() => new Map(picks.map((pick) => [pick.igdbId, pick])),
		[picks],
	);
	const details = useLoadedById(
		nearbySuggestionIds(order, activeId, 1),
		fetchGameHeroDetail,
	);
	const steamAppId = pickById.get(activeId)?.steamAppId ?? null;
	const media = useLoadedById(steamAppId == null ? [] : [activeId], (id) =>
		fetchGameHeroMedia(id, pickById.get(id)?.steamAppId ?? 0),
	);
	const items = useMemo(
		() =>
			picks.map((pick): SuggestionItem => {
				const steam = media.get(pick.igdbId);
				return {
					id: pick.igdbId,
					listing: { media: "game", id: pick.igdbId },
					href: `/games/${pick.igdbId}`,
					title: pick.title,
					art: igdbCardArt(pick.backdropUrl ?? pick.coverUrl),
					logoUrl: details.get(pick.igdbId)?.titleLogoUrl ?? null,
					facts: [
						...(pick.year != null ? [String(pick.year)] : []),
						...pick.genres.slice(0, 2),
					],
					provider: null,
					trailer: null,
					video: steam ? pickHeroSteamVideo(steam) : null,
				};
			}),
		[details, media, picks],
	);

	const leave = (igdbId: number) => {
		setPatronMoved(true);
		setChosenId(neighbourAfterRemoval(order, igdbId));
		onHide(igdbId);
	};

	/** Loading the details also saves the game on the server, which logging and saving need. */
	const detailFor = async (igdbId: number) =>
		details.get(igdbId) ?? (await fetchGameHeroDetail(igdbId));

	const openPlayed = async (pick: GameForYouPick) => {
		try {
			const detail = await detailFor(pick.igdbId);
			openGameQuickLog({
				gameId: pick.igdbId,
				title: pick.title,
				coverUrl: pick.coverUrl,
				platforms: detail.platforms,
				averageRating: detail.averageRating,
				onSuccess: () => leave(pick.igdbId),
			});
		} catch (error) {
			console.error("[games] hero detail failed", error);
			toast.failed("Couldn't open this game", () => openPlayed(pick));
		}
	};

	const addToWishlist = async (pick: GameForYouPick) => {
		setBusyId(pick.igdbId);
		try {
			await detailFor(pick.igdbId);
			const res = await fetch(`${stillApiOrigin()}/api/game-wishlist`, {
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ gameId: pick.igdbId }),
			});
			if (!res.ok) throw new Error(`wishlist ${res.status}`);
			announceSavedFlight({ imageUrl: pick.coverUrl });
			toast.success("Saved to your wishlist", {
				art: { title: pick.title, posterUrl: pick.coverUrl },
				icon: "bookmark",
			});
			leave(pick.igdbId);
		} catch (error) {
			console.error("[games] wishlist save failed", error);
			toast.failed("Couldn't save to wishlist", () => addToWishlist(pick));
		} finally {
			setBusyId(null);
		}
	};

	return (
		<SuggestionCards
			items={items}
			order={order}
			activeId={activeId}
			label="Games picked for you"
			patronMoved={patronMoved}
			onSettle={(id) => {
				setPatronMoved(true);
				setChosenId(id);
			}}
			renderEyebrow={(id) => {
				const pick = pickById.get(id);
				return (
					<SuggestionReasonEyebrow
						lead={id === todayId ? "Today’s pick" : null}
						titles={pick ? gameReasonTitles(pick) : []}
					/>
				);
			}}
			renderActions={(item) => {
				const pick = pickById.get(item.id);
				if (!pick) return null;
				return (
					<SuggestionCardButtons
						icon={<BookmarkGlyph18 aria-hidden />}
						label="Add"
						labelRest=" to wishlist"
						disabled={busyId === item.id}
						onClick={() => void addToWishlist(pick)}
						menu={{
							title: item.title,
							items: [
								{
									label: "Add to played",
									Icon: CircleCheckGlyph18,
									onSelect: () => void openPlayed(pick),
								},
								{
									label: "Not interested",
									Icon: ThumbsDownGlyph18,
									onSelect: () => {
										rememberGamesForYouDismissed(item.id);
										leave(item.id);
									},
								},
								{
									label: "Open game page",
									Icon: GamepadGlyph18,
									onSelect: () => router.push(item.href as Route),
								},
							],
						}}
					/>
				);
			}}
		/>
	);
}
