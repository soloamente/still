import IconHeartFilled from "@still/ui/icons/heart-filled";
import { cn } from "@still/ui/lib/utils";
import Link from "next/link";

import { PatronPortraitAvatar } from "@/components/profile/patron-portrait-avatar";
import { HoverHint } from "@/components/ui/hover-hint";
import {
	type CircleMedia,
	type CircleReaction,
	circleVerdict,
} from "@/lib/circle-verdict";
import { formatStoredLogRatingDisplay } from "@/lib/log-rating";
import { inferAnimatedFromProfileUrl } from "@/lib/profile-media";

/** Portraits in the card's corner before "+N". */
const MAX_PORTRAITS = 4;

const FADE_IN_CLASSNAME =
	"fade-in animate-in duration-300 motion-reduce:animate-none";

function Portrait({ person, size }: { person: CircleReaction; size: number }) {
	return (
		<PatronPortraitAvatar
			handle={person.handle}
			avatarUrl={person.image}
			name={person.displayName}
			width={size}
			height={size}
			className="size-full rounded-full"
			isAnimated={inferAnimatedFromProfileUrl(
				person.image,
				person.avatarIsAnimated,
			)}
		/>
	);
}

/** A portrait with the score that person gave, or a heart for a favorite. */
function ScoredPortrait({ person }: { person: CircleReaction }) {
	const score = formatStoredLogRatingDisplay(person.rating);
	const said = score ?? (person.liked ? "Favorite" : null);
	return (
		<HoverHint label={person.displayName}>
			<Link
				href={`/profile/${person.handle}`}
				aria-label={
					said ? `${person.displayName}, ${said}` : person.displayName
				}
				draggable={false}
				className="pointer-events-auto relative block size-11 rounded-full outline-none transition-transform duration-200 ease-out focus-visible:ring-2 focus-visible:ring-pure-white motion-reduce:transition-none [@media(hover:hover)]:hover:-translate-y-0.5"
			>
				<Portrait person={person} size={44} />
				{said ? (
					<span
						aria-hidden
						className="absolute -bottom-2 left-1/2 flex h-5 min-w-7 -translate-x-1/2 items-center justify-center rounded-full bg-absolute-black/75 px-1.5 font-semibold text-pure-white text-xs tabular-nums"
					>
						{score ?? <IconHeartFilled size="12px" />}
					</span>
				) : null}
			</Link>
		</HoverHint>
	);
}

/**
 * What people the patron follows made of a suggestion. Wide cards show it in
 * the bottom right corner, across from "Similar to", with everyone's score.
 * Narrow cards have no free corner, so it takes the line above the title.
 */
export function SuggestionCircle({
	reactions,
	media,
}: {
	reactions: readonly CircleReaction[];
	media: CircleMedia;
}) {
	const verdict = circleVerdict(reactions, media);
	if (!verdict) return null;
	const shown = reactions.slice(
		0,
		reactions.length > MAX_PORTRAITS ? MAX_PORTRAITS - 1 : MAX_PORTRAITS,
	);
	const more = reactions.length - shown.length;

	return (
		<>
			<p
				className={cn(
					"suggestion-circle-narrow flex max-w-full items-center gap-2 font-semibold text-pure-white text-sm [text-shadow:0_0_0.75rem_rgb(0_0_0/0.7),0_0_0.25rem_rgb(0_0_0/0.45)]",
					FADE_IN_CLASSNAME,
				)}
			>
				<span aria-hidden className="flex shrink-0 -space-x-1.5">
					{reactions.slice(0, 2).map((person) => (
						<span
							key={person.userId}
							className="relative block size-6 overflow-hidden rounded-full"
						>
							<Portrait person={person} size={24} />
						</span>
					))}
				</span>
				<span className="truncate">{verdict}</span>
			</p>
			<div
				className={cn(
					"suggestion-reason-wide absolute right-[calc(var(--card-w)*0.032)] bottom-[calc(var(--card-w)*0.032)] max-w-56 text-right",
					FADE_IN_CLASSNAME,
				)}
			>
				<p className="mb-2.5 text-balance font-medium text-pure-white/80 text-sm">
					{verdict}
				</p>
				<ul className="flex justify-end -space-x-2.5 pb-2">
					{shown.map((person) => (
						<li
							key={person.userId}
							className="relative focus-within:z-10 [@media(hover:hover)]:hover:z-10"
						>
							<ScoredPortrait person={person} />
						</li>
					))}
					{more > 0 ? (
						<li className="flex size-11 items-center justify-center rounded-full bg-absolute-black/85 font-semibold text-pure-white text-sm tabular-nums">
							<span aria-hidden>+{more}</span>
							<span className="sr-only">{more} more people you follow</span>
						</li>
					) : null}
				</ul>
			</div>
		</>
	);
}
