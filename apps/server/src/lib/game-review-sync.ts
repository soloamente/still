const STEAM_REVIEW_MISSED_NOTE = "Steam review was not brought over";

export function steamPublishOutcome(input: {
	preferenceOn: boolean;
	steamReachable: boolean;
	steamRecommendationId: string | null;
	existingIds: readonly string[];
}): {
	saveLog: true;
	insertReview: boolean;
	note: string | null;
	steamSync: boolean;
} {
	if (!input.preferenceOn || !input.steamRecommendationId) {
		return { saveLog: true, insertReview: false, note: null, steamSync: false };
	}
	if (!input.steamReachable) {
		return {
			saveLog: true,
			insertReview: false,
			note: STEAM_REVIEW_MISSED_NOTE,
			steamSync: false,
		};
	}
	if (input.existingIds.includes(input.steamRecommendationId)) {
		return { saveLog: true, insertReview: false, note: null, steamSync: false };
	}
	return { saveLog: true, insertReview: true, note: null, steamSync: true };
}

export function reviewSyncAfterLocalEdit(): { steamSync: false } {
	return { steamSync: false };
}

export function reviewSyncAfterSteamEdit(input: { steamSync: boolean }): {
	replaceBodyFromSteam: boolean;
} {
	return { replaceBodyFromSteam: input.steamSync };
}

export function reviewSyncAfterSteamDeletion(): {
	steamSync: false;
	keepSenseCopy: true;
} {
	return { steamSync: false, keepSenseCopy: true };
}
