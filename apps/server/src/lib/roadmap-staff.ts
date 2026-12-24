import {
	db,
	profile,
	type RoadmapSuggestionStatus,
	roadmapItem,
	roadmapSuggestion,
	roadmapVote,
} from "@still/db";
import { and, asc, count, desc, eq, isNull, ne } from "drizzle-orm";

import { makeId } from "./cuid";
import { deliverNotification } from "./notification-delivery";
import { countVotes } from "./roadmap";
import { isVotable, type RoadmapItemValues } from "./roadmap-input";

/** Every unmerged feature, drafts and private notes included. Staff only. */
export async function listStaffRoadmapItems() {
	const [rows, voteRows] = await Promise.all([
		db
			.select()
			.from(roadmapItem)
			.where(isNull(roadmapItem.mergedIntoId))
			.orderBy(asc(roadmapItem.sortOrder), desc(roadmapItem.createdAt)),
		db
			.select({ itemId: roadmapVote.itemId, votes: count() })
			.from(roadmapVote)
			.groupBy(roadmapVote.itemId),
	]);
	const votes = new Map(voteRows.map((row) => [row.itemId, row.votes]));
	return rows.map((row) => ({ ...row, votes: votes.get(row.id) ?? 0 }));
}

export async function createRoadmapItem(
	values: RoadmapItemValues,
): Promise<string> {
	const id = makeId("rmi");
	await db.insert(roadmapItem).values({ id, ...values });
	return id;
}

export async function updateRoadmapItem(
	id: string,
	values: RoadmapItemValues,
): Promise<boolean> {
	const rows = await db
		.update(roadmapItem)
		.set({ ...values, updatedAt: new Date() })
		.where(and(eq(roadmapItem.id, id), isNull(roadmapItem.mergedIntoId)))
		.returning({ id: roadmapItem.id });
	return rows.length > 0;
}

/** Only drafts can go: a published feature may hold votes and shared links. */
export async function deleteRoadmapDraft(
	id: string,
): Promise<{ ok: true } | { error: "not_found" | "not_draft" }> {
	const [item] = await db
		.select({ isPublished: roadmapItem.isPublished })
		.from(roadmapItem)
		.where(eq(roadmapItem.id, id))
		.limit(1);
	if (!item) return { error: "not_found" };
	if (item.isPublished || (await countVotes(id)) > 0) {
		return { error: "not_draft" };
	}
	await db
		.delete(roadmapItem)
		.where(and(eq(roadmapItem.id, id), eq(roadmapItem.isPublished, false)));
	return { ok: true };
}

async function findPublishedItem(id: string) {
	const [item] = await db
		.select({ title: roadmapItem.title, status: roadmapItem.status })
		.from(roadmapItem)
		.where(
			and(
				eq(roadmapItem.id, id),
				eq(roadmapItem.isPublished, true),
				isNull(roadmapItem.mergedIntoId),
			),
		)
		.limit(1);
	return item ?? null;
}

/**
 * Folds one feature into another. Someone who voted for both counts once. The
 * steps run in an order that is safe to repeat if one of them fails.
 */
export async function mergeRoadmapItems(args: {
	fromId: string;
	intoId: string;
}): Promise<{ votes: number } | { error: "not_found" | "same" }> {
	if (args.fromId === args.intoId) return { error: "same" };
	const [from] = await db
		.select({ id: roadmapItem.id })
		.from(roadmapItem)
		.where(
			and(eq(roadmapItem.id, args.fromId), isNull(roadmapItem.mergedIntoId)),
		)
		.limit(1);
	if (!from || !(await findPublishedItem(args.intoId))) {
		return { error: "not_found" };
	}

	const voters = await db
		.select({ userId: roadmapVote.userId })
		.from(roadmapVote)
		.where(eq(roadmapVote.itemId, args.fromId));
	if (voters.length > 0) {
		await db
			.insert(roadmapVote)
			.values(
				voters.map((voter) => ({ userId: voter.userId, itemId: args.intoId })),
			)
			.onConflictDoNothing();
	}
	await db
		.update(roadmapSuggestion)
		.set({ itemId: args.intoId })
		.where(eq(roadmapSuggestion.itemId, args.fromId));
	// Earlier merges point straight at the final feature.
	await db
		.update(roadmapItem)
		.set({ mergedIntoId: args.intoId })
		.where(
			and(
				eq(roadmapItem.mergedIntoId, args.fromId),
				ne(roadmapItem.id, args.intoId),
			),
		);
	await db
		.update(roadmapItem)
		.set({
			mergedIntoId: args.intoId,
			isPublished: false,
			updatedAt: new Date(),
		})
		.where(eq(roadmapItem.id, args.fromId));
	return { votes: await countVotes(args.intoId) };
}

export async function listRoadmapSuggestions(status: RoadmapSuggestionStatus) {
	return db
		.select({
			id: roadmapSuggestion.id,
			title: roadmapSuggestion.title,
			details: roadmapSuggestion.details,
			status: roadmapSuggestion.status,
			replyNote: roadmapSuggestion.replyNote,
			createdAt: roadmapSuggestion.createdAt,
			handle: profile.handle,
			displayName: profile.displayName,
			itemTitle: roadmapItem.title,
		})
		.from(roadmapSuggestion)
		.leftJoin(profile, eq(roadmapSuggestion.userId, profile.userId))
		.leftJoin(roadmapItem, eq(roadmapSuggestion.itemId, roadmapItem.id))
		.where(eq(roadmapSuggestion.status, status))
		.orderBy(desc(roadmapSuggestion.createdAt))
		.limit(200);
}

/** Takes a pending suggestion, so two reviewers can't both answer it. */
async function claimSuggestion(args: {
	id: string;
	reviewerId: string;
	status: Exclude<RoadmapSuggestionStatus, "pending">;
	itemId?: string;
	replyNote?: string | null;
}) {
	const [row] = await db
		.update(roadmapSuggestion)
		.set({
			status: args.status,
			itemId: args.itemId ?? null,
			replyNote: args.replyNote ?? null,
			reviewedByUserId: args.reviewerId,
			reviewedAt: new Date(),
		})
		.where(
			and(
				eq(roadmapSuggestion.id, args.id),
				eq(roadmapSuggestion.status, "pending"),
			),
		)
		.returning({
			userId: roadmapSuggestion.userId,
			title: roadmapSuggestion.title,
		});
	return row ?? null;
}

async function releaseSuggestion(id: string): Promise<void> {
	await db
		.update(roadmapSuggestion)
		.set({
			status: "pending",
			itemId: null,
			reviewedByUserId: null,
			reviewedAt: null,
		})
		.where(eq(roadmapSuggestion.id, id));
}

async function addVote(userId: string, itemId: string): Promise<void> {
	await db.insert(roadmapVote).values({ userId, itemId }).onConflictDoNothing();
}

function itemHref(itemId: string): string {
	return `/roadmap?item=${encodeURIComponent(itemId)}`;
}

/** Publishes the suggestion as a feature, with the wording staff settled on. */
export async function addSuggestionAsItem(args: {
	id: string;
	reviewerId: string;
	values: RoadmapItemValues;
}): Promise<{ itemId: string } | { error: "not_pending" }> {
	const claimed = await claimSuggestion({
		id: args.id,
		reviewerId: args.reviewerId,
		status: "added",
	});
	if (!claimed) return { error: "not_pending" };

	let itemId: string;
	try {
		itemId = await createRoadmapItem({ ...args.values, isPublished: true });
	} catch (error) {
		await releaseSuggestion(args.id);
		throw error;
	}
	await db
		.update(roadmapSuggestion)
		.set({ itemId })
		.where(eq(roadmapSuggestion.id, args.id));
	if (isVotable(args.values.status)) await addVote(claimed.userId, itemId);
	await deliverNotification({
		userId: claimed.userId,
		kind: "roadmap.suggestion",
		title: "Your suggestion is on the roadmap",
		body: args.values.title,
		payload: { href: itemHref(itemId) },
	});
	return { itemId };
}

export async function mergeSuggestion(args: {
	id: string;
	reviewerId: string;
	itemId: string;
}): Promise<{ ok: true } | { error: "not_pending" | "item_not_found" }> {
	const item = await findPublishedItem(args.itemId);
	if (!item) return { error: "item_not_found" };
	const claimed = await claimSuggestion({
		id: args.id,
		reviewerId: args.reviewerId,
		status: "merged",
		itemId: args.itemId,
	});
	if (!claimed) return { error: "not_pending" };
	const isOpen = isVotable(item.status);
	if (isOpen) await addVote(claimed.userId, args.itemId);
	await deliverNotification({
		userId: claimed.userId,
		kind: "roadmap.suggestion",
		title: "Your suggestion matches a feature on the roadmap",
		body: isOpen ? `${item.title}. Your vote is on it.` : item.title,
		payload: { href: itemHref(args.itemId) },
	});
	return { ok: true };
}

export async function declineSuggestion(args: {
	id: string;
	reviewerId: string;
	replyNote: string | null;
}): Promise<{ ok: true } | { error: "not_pending" }> {
	const claimed = await claimSuggestion({
		id: args.id,
		reviewerId: args.reviewerId,
		status: "declined",
		replyNote: args.replyNote,
	});
	if (!claimed) return { error: "not_pending" };
	await deliverNotification({
		userId: claimed.userId,
		kind: "roadmap.suggestion",
		title: "Your suggestion won't be added for now",
		body: args.replyNote ?? claimed.title,
		payload: { href: "/roadmap" },
	});
	return { ok: true };
}
