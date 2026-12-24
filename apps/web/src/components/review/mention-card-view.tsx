"use client";

import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import { useState } from "react";

import { MemberCard } from "@/components/review/member-card";
import {
	ArtCard,
	ArtCardBackdrop,
	ArtCardFan,
	ArtCardHeading,
	ArtCardMeter,
	ArtCardPoster,
	ArtCardRow,
	ArtCardScore,
} from "@/components/ui/art-card";
import type {
	MentionCard,
	PersonMentionCard,
	SeasonProgress,
	TitleMentionCard,
} from "@/lib/mention-card";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

function progressLabel({ watched, total }: SeasonProgress): string {
	return `${watched} of ${total} episodes watched`;
}

/** One figure per card: your place in the season if you have one, else the score. */
function TitleCard({ card }: { card: TitleMentionCard }) {
	const { progress, score } = card;
	return (
		<ArtCard className="justify-end gap-4 pb-4.5">
			{card.backdropUrl ? <ArtCardBackdrop src={card.backdropUrl} /> : null}
			<ArtCardRow className={cn(progress && "items-center")}>
				{card.posterUrl ? (
					<ArtCardPoster
						src={card.posterUrl}
						className={cn(progress && "w-12")}
					/>
				) : null}
				<ArtCardHeading
					title={card.title}
					meta={progress ? `Season ${progress.seasonNumber}` : card.year}
				/>
				{score && !progress ? (
					<ArtCardScore value={score} label="Community score" />
				) : null}
			</ArtCardRow>
			{progress ? (
				<ArtCardMeter
					value={progress.watched}
					max={progress.total}
					label={progressLabel(progress)}
				/>
			) : null}
		</ArtCard>
	);
}

/** Face, or the first letter when there is no picture or it fails to load. */
function Portrait({
	card,
	className,
}: {
	card: PersonMentionCard;
	className: string;
}) {
	const [hasFailed, setHasFailed] = useState(false);
	return (
		<span
			aria-hidden
			className={cn(
				"relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground/12 font-medium",
				className,
			)}
		>
			{card.portraitUrl && !hasFailed ? (
				<Image
					src={tmdbCorsSrc(card.portraitUrl)}
					crossOrigin={tmdbCrossOrigin(card.portraitUrl)}
					alt=""
					fill
					sizes="88px"
					unoptimized
					onError={() => setHasFailed(true)}
					className="object-cover object-[50%_15%]"
				/>
			) : (
				card.name.charAt(0).toUpperCase()
			)}
		</span>
	);
}

function PersonCard({ card }: { card: PersonMentionCard }) {
	if (card.posterUrls.length === 0) {
		return (
			<ArtCard className="items-center justify-center gap-3 px-4.5">
				<Portrait card={card} className="size-22 text-3xl" />
				<span className="max-w-full truncate font-medium text-lg leading-snug">
					{card.name}
				</span>
			</ArtCard>
		);
	}
	return (
		<ArtCard className="items-center pt-4.5">
			<span className="relative z-2 flex max-w-[calc(100%-2.25rem)] items-center gap-2 rounded-full bg-foreground/10 p-1.25 pr-3.5">
				<Portrait card={card} className="size-7 text-sm" />
				<span className="truncate font-medium text-[0.9375rem] leading-snug">
					{card.name}
				</span>
			</span>
			<ArtCardFan posterUrls={card.posterUrls} />
		</ArtCard>
	);
}

type MentionCardViewProps = {
	card: MentionCard;
	onFollowChange: (isFollowing: boolean) => void;
	onSignInNeeded: () => void;
};

export function MentionCardView({
	card,
	onFollowChange,
	onSignInNeeded,
}: MentionCardViewProps) {
	switch (card.kind) {
		case "title":
			return <TitleCard card={card} />;
		case "person":
			return <PersonCard card={card} />;
		case "member":
			return (
				<MemberCard
					card={card}
					onFollowChange={onFollowChange}
					onSignInNeeded={onSignInNeeded}
				/>
			);
	}
}
