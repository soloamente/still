import {
	reviewSyncAfterLocalEdit,
	reviewSyncAfterSteamDeletion,
	reviewSyncAfterSteamEdit,
} from "./game-review-sync";
export type MappedOwnSteamReview = {
	recommendationId: string;
	body: string;
} | null;

export function reviewListingIdError(
	movieId: number | undefined | null,
	gameId: number | undefined | null,
): string | null {
	const movie = movieId != null;
	const game = gameId != null;
	if (movie && game) return "Send only one of movieId or gameId";
	if (!movie && !game) return "Send movieId or gameId";
	return null;
}

/** Patron edits Sense copy — stop mirroring Steam. */
export function reviewPatchFieldsOnBodyEdit(bodyEdited: boolean): {
	steamSync?: false;
} {
	if (!bodyEdited) return {};
	return reviewSyncAfterLocalEdit();
}

export function resolveReviewBodyAfterSteamRefresh(input: {
	steamSync: boolean;
	senseBody: string;
	steamBody: string;
}): string {
	const { replaceBodyFromSteam } = reviewSyncAfterSteamEdit({
		steamSync: input.steamSync,
	});
	return replaceBodyFromSteam ? input.steamBody : input.senseBody;
}

export function reviewPatchWhenSteamReviewMissing(): {
	steamSync: false;
	keepSenseCopy: true;
} {
	return reviewSyncAfterSteamDeletion();
}

/** Manual Steam publish — never flip an existing row's steamSync to false. */
export function manualSteamReviewPublishPlan(input: {
	mapped: MappedOwnSteamReview;
	existing: { id: string; steamSync: boolean } | null;
}): {
	shouldInsert: boolean;
	steamSync: boolean;
	body: string | null;
	recommendationId: string | null;
} {
	if (!input.mapped) {
		return {
			shouldInsert: false,
			steamSync: false,
			body: null,
			recommendationId: null,
		};
	}
	if (input.existing) {
		return {
			shouldInsert: false,
			steamSync: input.existing.steamSync,
			body: null,
			recommendationId: input.mapped.recommendationId,
		};
	}
	return {
		shouldInsert: true,
		steamSync: true,
		body: input.mapped.body,
		recommendationId: input.mapped.recommendationId,
	};
}
