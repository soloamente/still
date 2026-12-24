"use client";

import { cn } from "@still/ui/lib/utils";

import { PatronPortraitWithAura } from "@/components/profile/patron-portrait-with-aura";
import { MemberFollowButton } from "@/components/review/member-follow-button";
import {
	ArtCard,
	ArtCardBackdrop,
	ArtCardPoster,
	ArtCardStats,
} from "@/components/ui/art-card";
import type { MemberMentionCard } from "@/lib/mention-card";

const PORTRAIT_SIZE_PX = 64;

type MemberCardProps = {
	card: MemberMentionCard;
	onFollowChange: (isFollowing: boolean) => void;
	onSignInNeeded: () => void;
};

/** A Sense member at a glance: who they are, how you compare, and a way to follow. */
export function MemberCard({
	card,
	onFollowChange,
	onSignInNeeded,
}: MemberCardProps) {
	const { bannerUrl, bio, handle, name, posterUrls, stats, taste, userId } =
		card;
	const hasFoot = stats.length > 0 || posterUrls.length > 0;
	return (
		<ArtCard
			className={cn("h-auto px-4.5 pb-4.5", bannerUrl ? "pt-18" : "pt-4.5")}
		>
			{bannerUrl ? <ArtCardBackdrop src={bannerUrl} className="h-34" /> : null}

			<span className="relative flex items-end justify-between gap-3">
				<PatronPortraitWithAura
					handle={handle}
					name={name}
					avatarUrl={card.avatarUrl}
					planTier={card.planTier}
					staffRole={card.staffRole}
					width={PORTRAIT_SIZE_PX}
					height={PORTRAIT_SIZE_PX}
					className="rounded-full"
				/>
				{userId ? (
					<MemberFollowButton
						userId={userId}
						name={name}
						isFollowing={card.isFollowing}
						onChange={onFollowChange}
						onSignInNeeded={onSignInNeeded}
					/>
				) : null}
			</span>

			<span className="relative mt-3 truncate font-medium text-lg leading-snug">
				{name}
			</span>
			<span className="relative truncate text-foreground/65 text-sm">
				@{handle}
				{taste ? ` · ${taste}` : null}
				{card.isPrivate ? " · Private profile" : null}
			</span>

			{bio ? (
				<span className="relative mt-2.5 line-clamp-2 text-pretty text-sm leading-normal">
					{bio}
				</span>
			) : null}

			{hasFoot ? (
				<span className="relative mt-4 flex items-end justify-between gap-3">
					<ArtCardStats stats={stats} />
					<span aria-hidden className="flex shrink-0 gap-1">
						{posterUrls.map((src) => (
							<ArtCardPoster key={src} src={src} className="w-9 rounded-md" />
						))}
					</span>
				</span>
			) : null}
		</ArtCard>
	);
}
