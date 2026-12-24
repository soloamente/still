"use client";

import { ShimmerBone } from "@still/ui/components/skeleton-shimmer";
import { cn } from "@still/ui/lib/utils";

import { SuggestionBleed } from "@/components/home/suggestion-bleed";
import { SuggestionCardsSkeleton } from "@/components/home/suggestion-cards-skeleton";
import { TmdbLobbySkeleton } from "@/components/home/tmdb-lobby-skeleton";
import { authClient } from "@/lib/auth-client";
import {
	HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
	HOME_MOVIE_LOBBY_CARD_RADIUS_CLASSNAME,
	HOME_MOVIE_LOBBY_STACK_CLASSNAME,
} from "@/lib/home-lobby-catalogue-layout";

const RAIL_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"] as const;

/** Continue watching, at the size of the real row. */
function EpisodeRailSkeleton() {
	return (
		<div aria-hidden className="-mr-[15px] shrink-0 overflow-hidden py-3">
			<div className="flex h-10 items-center pl-1">
				<ShimmerBone className="h-5 w-44 rounded-full" />
			</div>
			<div className="flex gap-4 pt-3 pb-2">
				{RAIL_KEYS.map((key) => (
					<div
						key={key}
						className="w-[min(17rem,72vw)] shrink-0 sm:w-[clamp(17rem,15vw,23rem)]"
					>
						<ShimmerBone className="aspect-3/2 w-full rounded-[1.5rem]" />
					</div>
				))}
			</div>
		</div>
	);
}

/** What sits above the catalogue once signed in: the card row, then the row under it. */
export function LobbyTopSkeleton({ rail }: { rail: "episodes" | "posters" }) {
	return (
		<>
			<SuggestionBleed>
				<SuggestionCardsSkeleton label="Loading suggestions" />
			</SuggestionBleed>
			{rail === "episodes" ? (
				<EpisodeRailSkeleton />
			) : (
				<div
					aria-hidden
					className="flex h-[19.6875rem] shrink-0 flex-col gap-4 overflow-hidden rounded-[2rem] bg-card pt-6 pl-4 sm:pt-7"
				>
					<ShimmerBone className="h-4 w-36 rounded-full" />
					<div className="flex gap-2.5">
						{RAIL_KEYS.map((key) => (
							<ShimmerBone
								key={key}
								className="aspect-2/3 w-[8.25rem] rounded-[1.5rem] sm:w-36"
							/>
						))}
					</div>
				</div>
			)}
		</>
	);
}

/** Route loader for `/home` and `/games`, card for card like the page. */
export function HeroLobbyLoading({ rail }: { rail: "episodes" | "posters" }) {
	const session = authClient.useSession();
	// Guests get no suggestions, so their page starts at the catalogue.
	const isGuest = !session.isPending && session.data == null;
	return (
		<div
			className={cn(
				HOME_MOVIE_LOBBY_STACK_CLASSNAME,
				"flex-1 overflow-visible bg-background",
			)}
		>
			{isGuest ? null : <LobbyTopSkeleton rail={rail} />}
			<section
				className={cn(
					HOME_LOBBY_CATALOGUE_SECTION_BASE_CLASSNAME,
					HOME_MOVIE_LOBBY_CARD_RADIUS_CLASSNAME,
					"overflow-visible",
				)}
			>
				<TmdbLobbySkeleton />
			</section>
		</div>
	);
}
