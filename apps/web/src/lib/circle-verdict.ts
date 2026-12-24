/** What someone the patron follows did with a title. From `GET /api/taste/circle`. */
export type CircleReaction = {
	userId: string;
	handle: string;
	displayName: string;
	image: string | null;
	avatarIsAnimated: boolean;
	/** Stored tenths, 0 to 100. */
	rating: number | null;
	liked: boolean;
	progress: "finished" | "started" | "dropped";
};

export type CircleMedia = "movie" | "tv" | "game";

type Feeling = "loved" | "liked" | "mixed" | "disliked" | "dropped";

const LOVED_FROM = 80;
const LIKED_FROM = 65;
const MIXED_FROM = 45;

const FEELING_COPY: Record<Feeling, string> = {
	loved: "loved it",
	liked: "liked it",
	mixed: "had mixed feelings",
	disliked: "didn’t like it",
	dropped: "dropped it",
};

/** `null` when they logged it and said nothing about it. */
function feelingOf(reaction: CircleReaction): Feeling | null {
	const { liked, rating, progress } = reaction;
	if (liked) return "loved";
	if (rating != null) {
		if (rating >= LOVED_FROM) return "loved";
		if (rating >= LIKED_FROM) return "liked";
		return rating >= MIXED_FROM ? "mixed" : "disliked";
	}
	return progress === "dropped" ? "dropped" : null;
}

const enjoyed = (feeling: Feeling) =>
	feeling === "loved" || feeling === "liked";

function firstName({ displayName, handle }: CircleReaction): string {
	return displayName.trim().split(/\s+/)[0] || handle;
}

function names(people: readonly CircleReaction[]): string {
	const [first, second] = people;
	if (!first) return "";
	if (!second) return firstName(first);
	if (people.length === 2)
		return `${firstName(first)} and ${firstName(second)}`;
	return `${firstName(first)} and ${people.length - 1} others`;
}

function activityCopy(
	people: readonly CircleReaction[],
	media: CircleMedia,
): string {
	const allStarted = people.every((person) => person.progress === "started");
	if (allStarted && media === "game") {
		return people.length === 1 ? "is playing it" : "are playing it";
	}
	if (allStarted) return "started it";
	return media === "game" ? "played it" : "watched it";
}

/**
 * One sentence for what the patron's circle made of a title. Agreement names
 * people, disagreement shows both sides, and a log without an opinion only
 * counts when nobody has one. `null` when nobody logged it.
 */
export function circleVerdict(
	reactions: readonly CircleReaction[],
	media: CircleMedia,
): string | null {
	if (reactions.length === 0) return null;

	const opinions = reactions.flatMap((person) => {
		const feeling = feelingOf(person);
		return feeling ? [{ person, feeling }] : [];
	});
	const [first] = opinions;
	if (!first) return `${names(reactions)} ${activityCopy(reactions, media)}`;

	const everyone = names(opinions.map(({ person }) => person));
	if (opinions.every(({ feeling }) => feeling === first.feeling)) {
		return `${everyone} ${FEELING_COPY[first.feeling]}`;
	}

	const fans = opinions.filter(({ feeling }) => enjoyed(feeling));
	const others = opinions.filter(({ feeling }) => !enjoyed(feeling));
	if (others.length === 0) return `${everyone} liked it`;
	if (fans.length === 0) return `${everyone} weren’t convinced`;

	const [fan] = fans;
	const [other] = others;
	if (opinions.length === 2 && fan && other) {
		return `${firstName(fan.person)} ${FEELING_COPY[fan.feeling]}, ${firstName(other.person)} ${FEELING_COPY[other.feeling]}`;
	}
	return `${fans.length} of ${opinions.length} you follow liked it`;
}
