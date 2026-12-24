import { ROADMAP_SUGGESTION_STATUSES } from "@still/db";
import { Elysia, t } from "elysia";

import { freshContext, requirePermission } from "../context";
import {
	parseReplyNote,
	parseRoadmapItem,
	RoadmapInputError,
} from "../lib/roadmap-input";
import {
	addSuggestionAsItem,
	createRoadmapItem,
	declineSuggestion,
	deleteRoadmapDraft,
	listRoadmapSuggestions,
	listStaffRoadmapItems,
	mergeRoadmapItems,
	mergeSuggestion,
	updateRoadmapItem,
} from "../lib/roadmap-staff";
import { writeAuditLog } from "../lib/staff-audit";

const optionalText = t.Optional(
	t.Union([t.String({ maxLength: 5000 }), t.Null()]),
);
const itemBody = t.Object({
	title: t.String({ maxLength: 500 }),
	summary: t.String({ maxLength: 1000 }),
	details: optionalText,
	area: optionalText,
	status: t.String({ maxLength: 20 }),
	startPeriod: optionalText,
	endPeriod: optionalText,
	releasedMonth: optionalText,
	staffNote: optionalText,
	sortOrder: t.Optional(t.Integer({ minimum: -10_000, maximum: 10_000 })),
	isPublished: t.Optional(t.Boolean()),
});

const NOT_PENDING = "Someone already answered this suggestion.";

/**
 * Checked in the handler, not in `onError`: the app's own error handler runs
 * first and would hide the reason behind a 500.
 */
function check<T>(parse: () => T): { value: T } | { problem: string } {
	try {
		return { value: parse() };
	} catch (error) {
		if (error instanceof RoadmapInputError) return { problem: error.message };
		throw error;
	}
}

/** Roadmap editor and suggestion queue. Owner and Admin only. */
export const staffRoadmapRoute = new Elysia({
	prefix: "/api/staff/roadmap",
	tags: ["staff"],
})
	.use(freshContext)
	.onBeforeHandle(async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		try {
			await requirePermission({ user }, { roadmap: ["edit"] });
		} catch (error) {
			if (error instanceof Error && error.message === "FORBIDDEN") {
				return status(403, "Not allowed");
			}
			throw error;
		}
	})
	.get("/items", async () => ({ items: await listStaffRoadmapItems() }))
	.post(
		"/items",
		async ({ user, body, status }) => {
			if (!user) return status(401, "Sign in");
			const checked = check(() => parseRoadmapItem(body));
			if ("problem" in checked) return status(400, checked.problem);
			const values = checked.value;
			const id = await createRoadmapItem(values);
			await writeAuditLog({
				actorId: user.id,
				action: "roadmap.create",
				targetType: "roadmap_item",
				targetId: id,
				metadata: { title: values.title, isPublished: values.isPublished },
			});
			return { id };
		},
		{ body: itemBody },
	)
	.patch(
		"/items/:id",
		async ({ user, params, body, status }) => {
			if (!user) return status(401, "Sign in");
			const checked = check(() => parseRoadmapItem(body));
			if ("problem" in checked) return status(400, checked.problem);
			const values = checked.value;
			if (!(await updateRoadmapItem(params.id, values))) {
				return status(404, "This feature no longer exists.");
			}
			await writeAuditLog({
				actorId: user.id,
				action: "roadmap.edit",
				targetType: "roadmap_item",
				targetId: params.id,
				metadata: {
					title: values.title,
					status: values.status,
					isPublished: values.isPublished,
				},
			});
			return { ok: true };
		},
		{ body: itemBody },
	)
	.delete("/items/:id", async ({ user, params, status }) => {
		if (!user) return status(401, "Sign in");
		const result = await deleteRoadmapDraft(params.id);
		if ("error" in result) {
			return result.error === "not_found"
				? status(404, "This feature no longer exists.")
				: status(
						409,
						"Only drafts without votes can be deleted. Unpublish it instead.",
					);
		}
		await writeAuditLog({
			actorId: user.id,
			action: "roadmap.delete",
			targetType: "roadmap_item",
			targetId: params.id,
		});
		return { ok: true };
	})
	.post(
		"/items/:id/merge",
		async ({ user, params, body, status }) => {
			if (!user) return status(401, "Sign in");
			const result = await mergeRoadmapItems({
				fromId: params.id,
				intoId: body.intoId,
			});
			if ("error" in result) {
				return result.error === "same"
					? status(400, "Pick a different feature.")
					: status(404, "Pick a published feature to merge into.");
			}
			await writeAuditLog({
				actorId: user.id,
				action: "roadmap.merge",
				targetType: "roadmap_item",
				targetId: params.id,
				metadata: { intoId: body.intoId },
			});
			return result;
		},
		{ body: t.Object({ intoId: t.String({ maxLength: 64 }) }) },
	)
	.get(
		"/suggestions",
		async ({ query }) => {
			const wanted = ROADMAP_SUGGESTION_STATUSES.find(
				(id) => id === query.status,
			);
			return { items: await listRoadmapSuggestions(wanted ?? "pending") };
		},
		{ query: t.Object({ status: t.Optional(t.String()) }) },
	)
	.post(
		"/suggestions/:id/add",
		async ({ user, params, body, status }) => {
			if (!user) return status(401, "Sign in");
			const checked = check(() => parseRoadmapItem(body));
			if ("problem" in checked) return status(400, checked.problem);
			const result = await addSuggestionAsItem({
				id: params.id,
				reviewerId: user.id,
				values: checked.value,
			});
			if ("error" in result) return status(409, NOT_PENDING);
			await writeAuditLog({
				actorId: user.id,
				action: "roadmap.suggestion.add",
				targetType: "roadmap_suggestion",
				targetId: params.id,
				metadata: { itemId: result.itemId },
			});
			return result;
		},
		{ body: itemBody },
	)
	.post(
		"/suggestions/:id/merge",
		async ({ user, params, body, status }) => {
			if (!user) return status(401, "Sign in");
			const result = await mergeSuggestion({
				id: params.id,
				reviewerId: user.id,
				itemId: body.itemId,
			});
			if ("error" in result) {
				return result.error === "not_pending"
					? status(409, NOT_PENDING)
					: status(404, "Pick a published feature to merge into.");
			}
			await writeAuditLog({
				actorId: user.id,
				action: "roadmap.suggestion.merge",
				targetType: "roadmap_suggestion",
				targetId: params.id,
				metadata: { itemId: body.itemId },
			});
			return result;
		},
		{ body: t.Object({ itemId: t.String({ maxLength: 64 }) }) },
	)
	.post(
		"/suggestions/:id/decline",
		async ({ user, params, body, status }) => {
			if (!user) return status(401, "Sign in");
			const checked = check(() => parseReplyNote(body.replyNote));
			if ("problem" in checked) return status(400, checked.problem);
			const result = await declineSuggestion({
				id: params.id,
				reviewerId: user.id,
				replyNote: checked.value,
			});
			if ("error" in result) return status(409, NOT_PENDING);
			await writeAuditLog({
				actorId: user.id,
				action: "roadmap.suggestion.decline",
				targetType: "roadmap_suggestion",
				targetId: params.id,
			});
			return result;
		},
		{ body: t.Object({ replyNote: optionalText }) },
	);
