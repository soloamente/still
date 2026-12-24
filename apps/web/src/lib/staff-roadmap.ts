import { api } from "@/lib/api";
import type { RoadmapStatus } from "@/lib/roadmap";
import { errorMessage } from "@/lib/staff-error-message";

/** Every field the editor sends; the server checks them all again. */
export type RoadmapDraft = {
	title: string;
	summary: string;
	details: string | null;
	area: string | null;
	status: RoadmapStatus;
	startPeriod: string | null;
	endPeriod: string | null;
	releasedMonth: string | null;
	staffNote: string | null;
	sortOrder: number;
	isPublished: boolean;
};

export type StaffRoadmapItem = RoadmapDraft & { id: string; votes: number };

export type StaffRoadmapSuggestion = {
	id: string;
	title: string;
	details: string | null;
	status: SuggestionStatus;
	replyNote: string | null;
	createdAt: string;
	handle: string | null;
	displayName: string | null;
	itemTitle: string | null;
};

export type SuggestionStatus = "pending" | "added" | "merged" | "declined";

export const EMPTY_ROADMAP_DRAFT: RoadmapDraft = {
	title: "",
	summary: "",
	details: null,
	area: null,
	status: "exploring",
	startPeriod: null,
	endPeriod: null,
	releasedMonth: null,
	staffNote: null,
	sortOrder: 0,
	isPublished: false,
};

type Response<T> = { data: T | null; error: { value: unknown } | null };

async function read<T>(call: Promise<unknown>, fallback: string): Promise<T> {
	const { data, error } = (await call) as Response<T>;
	if (error || data === null) {
		throw new Error(errorMessage(error?.value, fallback));
	}
	return data;
}

const roadmap = api.api.staff.roadmap;

export async function fetchStaffRoadmapItems(): Promise<StaffRoadmapItem[]> {
	const { items } = await read<{ items: StaffRoadmapItem[] }>(
		roadmap.items.get(),
		"Couldn't load the roadmap. Try again.",
	);
	return items;
}

export async function fetchRoadmapSuggestions(
	status: SuggestionStatus,
): Promise<StaffRoadmapSuggestion[]> {
	const { items } = await read<{ items: StaffRoadmapSuggestion[] }>(
		roadmap.suggestions.get({ query: { status } }),
		"Couldn't load suggestions. Try again.",
	);
	return items;
}

function draftBody(draft: RoadmapDraft): RoadmapDraft {
	return {
		title: draft.title,
		summary: draft.summary,
		details: draft.details,
		area: draft.area,
		status: draft.status,
		startPeriod: draft.startPeriod,
		endPeriod: draft.endPeriod,
		releasedMonth: draft.releasedMonth,
		staffNote: draft.staffNote,
		sortOrder: draft.sortOrder,
		isPublished: draft.isPublished,
	};
}

const SAVE_FAILED = "Couldn't save the feature. Try again.";
const ANSWER_FAILED = "Couldn't answer the suggestion. Try again.";

export const createRoadmapFeature = (draft: RoadmapDraft) =>
	read(roadmap.items.post(draftBody(draft)), SAVE_FAILED);

export const updateRoadmapFeature = (id: string, draft: RoadmapDraft) =>
	read(roadmap.items({ id }).patch(draftBody(draft)), SAVE_FAILED);

export const deleteRoadmapFeature = (id: string) =>
	read(roadmap.items({ id }).delete(), "Couldn't delete the draft. Try again.");

export const mergeRoadmapFeature = (id: string, intoId: string) =>
	read(
		roadmap.items({ id }).merge.post({ intoId }),
		"Couldn't merge the features. Try again.",
	);

export const addRoadmapSuggestion = (id: string, draft: RoadmapDraft) =>
	read(roadmap.suggestions({ id }).add.post(draftBody(draft)), ANSWER_FAILED);

export const mergeRoadmapSuggestion = (id: string, itemId: string) =>
	read(roadmap.suggestions({ id }).merge.post({ itemId }), ANSWER_FAILED);

export const declineRoadmapSuggestion = (id: string, replyNote: string) =>
	read(
		roadmap.suggestions({ id }).decline.post({ replyNote: replyNote || null }),
		ANSWER_FAILED,
	);
