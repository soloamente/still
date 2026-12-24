import {
	db,
	type RoadmapStatus,
	roadmapItem,
	roadmapSuggestion,
	roadmapVote,
} from "@still/db";
import {
	and,
	asc,
	count,
	desc,
	eq,
	inArray,
	isNotNull,
	isNull,
} from "drizzle-orm";

import { makeId } from "./cuid";
import { isVotable, type parseSuggestion } from "./roadmap-input";

/** Everything the public may see about a feature. Add a field here on purpose. */
export type PublicRoadmapItem = {
	id: string;
	title: string;
	summary: string;
	details: string | null;
	area: string | null;
	status: RoadmapStatus;
	startPeriod: string | null;
	endPeriod: string | null;
	releasedMonth: string | null;
	votes: number;
	/** Features merged into this one, so their old links still open it. */
	mergedIds: string[];
};

export type PublicRoadmap = {
	updatedAt: string | null;
	items: PublicRoadmapItem[];
};

const isPublic = and(
	eq(roadmapItem.isPublished, true),
	isNull(roadmapItem.mergedIntoId),
);

export async function getPublicRoadmap(): Promise<PublicRoadmap> {
	const [rows, voteRows, mergedRows] = await Promise.all([
		db
			.select({
				id: roadmapItem.id,
				title: roadmapItem.title,
				summary: roadmapItem.summary,
				details: roadmapItem.details,
				area: roadmapItem.area,
				status: roadmapItem.status,
				startPeriod: roadmapItem.startPeriod,
				endPeriod: roadmapItem.endPeriod,
				releasedMonth: roadmapItem.releasedMonth,
				updatedAt: roadmapItem.updatedAt,
			})
			.from(roadmapItem)
			.where(isPublic)
			.orderBy(asc(roadmapItem.sortOrder), desc(roadmapItem.createdAt)),
		db
			.select({ itemId: roadmapVote.itemId, votes: count() })
			.from(roadmapVote)
			.groupBy(roadmapVote.itemId),
		db
			.select({ id: roadmapItem.id, intoId: roadmapItem.mergedIntoId })
			.from(roadmapItem)
			.where(isNotNull(roadmapItem.mergedIntoId)),
	]);

	const votes = new Map(voteRows.map((row) => [row.itemId, row.votes]));
	const newest = rows.reduce(
		(latest, row) => Math.max(latest, row.updatedAt.getTime()),
		0,
	);
	return {
		updatedAt: newest > 0 ? new Date(newest).toISOString() : null,
		items: rows.map(({ updatedAt: _updatedAt, ...row }) => ({
			...row,
			votes: votes.get(row.id) ?? 0,
			mergedIds: mergedRows
				.filter((merged) => merged.intoId === row.id)
				.map((merged) => merged.id),
		})),
	};
}

export async function countVotes(itemId: string): Promise<number> {
	const [row] = await db
		.select({ votes: count() })
		.from(roadmapVote)
		.where(eq(roadmapVote.itemId, itemId));
	return row?.votes ?? 0;
}

/** The features this person voted for, each with its current total. */
export async function getMyRoadmapVotes(
	userId: string,
): Promise<Record<string, number>> {
	const mine = await db
		.select({ itemId: roadmapVote.itemId })
		.from(roadmapVote)
		.where(eq(roadmapVote.userId, userId));
	if (mine.length === 0) return {};
	const totals = await db
		.select({ itemId: roadmapVote.itemId, votes: count() })
		.from(roadmapVote)
		.where(
			inArray(
				roadmapVote.itemId,
				mine.map((row) => row.itemId),
			),
		)
		.groupBy(roadmapVote.itemId);
	return Object.fromEntries(totals.map((row) => [row.itemId, row.votes]));
}

export type VoteResult =
	| { voted: boolean; votes: number }
	| { error: "not_found" | "closed" };

/** Adds or takes back one vote. Repeating either changes nothing. */
export async function setRoadmapVote(args: {
	userId: string;
	itemId: string;
	voted: boolean;
}): Promise<VoteResult> {
	const [item] = await db
		.select({ status: roadmapItem.status })
		.from(roadmapItem)
		.where(and(eq(roadmapItem.id, args.itemId), isPublic))
		.limit(1);
	if (!item) return { error: "not_found" };
	if (!isVotable(item.status)) return { error: "closed" };

	if (args.voted) {
		await db
			.insert(roadmapVote)
			.values({ userId: args.userId, itemId: args.itemId })
			.onConflictDoNothing();
	} else {
		await db
			.delete(roadmapVote)
			.where(
				and(
					eq(roadmapVote.userId, args.userId),
					eq(roadmapVote.itemId, args.itemId),
				),
			);
	}
	return { voted: args.voted, votes: await countVotes(args.itemId) };
}

export async function createRoadmapSuggestion(args: {
	userId: string;
	input: ReturnType<typeof parseSuggestion>;
}): Promise<void> {
	await db.insert(roadmapSuggestion).values({
		id: makeId("rms"),
		userId: args.userId,
		title: args.input.title,
		details: args.input.details,
	});
}
