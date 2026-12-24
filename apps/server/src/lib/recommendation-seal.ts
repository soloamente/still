import { db, titleRecommendation } from "@still/db";
import { inArray } from "drizzle-orm";

type SealableRow = {
	kind: string;
	title: string;
	body: string | null;
	payload: unknown;
};

const text = (value: unknown): string | null =>
	typeof value === "string" && value.length > 0 ? value : null;

/** The recommendation behind a row that was sent sealed. */
function sealedRecommendationId(row: SealableRow): string | null {
	if (row.kind !== "recommendation.received") return null;
	const payload = (row.payload ?? {}) as Record<string, unknown>;
	return payload.sealed === true ? text(payload.recommendationId) : null;
}

/**
 * What the inbox may say before the seal is broken: who sent it, and nothing
 * that names the title. Fields are picked, not removed, so a new one stays out.
 */
export function sealRecommendationRow<Row extends SealableRow>(row: Row): Row {
	const payload = (row.payload ?? {}) as Record<string, unknown>;
	const sender = text(payload.fromName) ?? "Someone";
	return {
		...row,
		title: `${sender} sent you a sealed recommendation`,
		body: null,
		payload: {
			sealed: true,
			recommendationId: payload.recommendationId,
			fromUserId: payload.fromUserId,
			fromName: payload.fromName,
			fromHandle: payload.fromHandle,
		},
	};
}

/** Marks an opened row as such; everything else in it can be shown again. */
export function unsealRecommendationRow<Row extends SealableRow>(
	row: Row,
): Row {
	return { ...row, payload: { ...(row.payload as object), sealed: false } };
}

/** Hides the title of every recommendation its recipient hasn't opened yet. */
export async function withSealedRecommendations<Row extends SealableRow>(
	rows: Row[],
): Promise<Row[]> {
	const ids = rows.flatMap((row) => sealedRecommendationId(row) ?? []);
	if (ids.length === 0) return rows;
	const sent = await db
		.select({
			id: titleRecommendation.id,
			openedAt: titleRecommendation.openedAt,
		})
		.from(titleRecommendation)
		.where(inArray(titleRecommendation.id, ids));
	const opened = new Set(sent.flatMap((rec) => (rec.openedAt ? rec.id : [])));
	return rows.map((row) => {
		const id = sealedRecommendationId(row);
		if (!id) return row;
		return opened.has(id)
			? unsealRecommendationRow(row)
			: sealRecommendationRow(row);
	});
}
