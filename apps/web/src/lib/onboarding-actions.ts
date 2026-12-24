import { z } from "zod";

import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import {
	confirmEmailErrorMessage,
	sendConfirmCodeErrorMessage,
} from "@/lib/confirm-email-code";
import { rankByTitleMatch } from "@/lib/onboarding-deck-order";
import type {
	OnboardingDeck,
	OnboardingRating,
	OnboardingTitle,
} from "@/lib/onboarding-title";
import { PROFILE_PREF_CATALOG_TMDB_WATCH_REGION } from "@/lib/profile-preferences";
import {
	fetchGamesSearch,
	fetchMoviesSearch,
	fetchTasteSuggestedPatrons,
	fetchTvSearch,
} from "@/lib/still-api-fetch";
import { stillApiOrigin } from "@/lib/still-api-origin";
import { uploadProfileMeAsset } from "@/lib/upload-profile-me-asset";

const titleSchema = z.object({
	kind: z.enum(["movie", "tv", "game"]),
	id: z.number(),
	title: z.string(),
	year: z.number().nullable(),
	posterUrl: z.string(),
	genres: z.array(z.string()),
});
const deckSchema = z.object({
	movies: z.array(titleSchema),
	shows: z.array(titleSchema),
	games: z.array(titleSchema),
});

const personSchema = z.object({
	userId: z.string(),
	handle: z.string(),
	displayName: z.string().nullable(),
	image: z.string().nullable(),
	compatibilityPercent: z.number(),
	sharedWatches: z.number(),
	sharedGenrePhrase: z.string().nullable(),
});
export type OnboardingPerson = z.infer<typeof personSchema>;

const PEOPLE_SHOWN = 6;

const screenRowSchema = z.object({
	id: z.number(),
	title: z.string(),
	poster_url: z.string().nullish(),
	genre_ids: z.array(z.number()).nullish(),
	release_date: z.string().nullish(),
	first_air_date: z.string().nullish(),
});
const gameRowSchema = z.object({
	igdbId: z.number(),
	title: z.string(),
	coverUrl: z.string().nullish(),
});

export type OnboardingProfileInput = {
	handle: string;
	displayName: string;
	region: string | null;
};

/** `isNewAddress`: correcting the one they signed up with. */
type EmailCodeTarget = { email: string; isNewAddress: boolean };

/** Everything the setup reads or writes. The preview page swaps the writes out. */
export type OnboardingActions = {
	loadDeck: (signal: AbortSignal) => Promise<OnboardingDeck>;
	uploadPortrait: (file: File) => Promise<void>;
	saveProfile: (input: OnboardingProfileInput) => Promise<void>;
	saveRatings: (
		ratings: readonly OnboardingRating[],
	) => Promise<{ headline: string | null }>;
	sendEmailCode: (target: EmailCodeTarget) => Promise<void>;
	confirmEmail: (target: EmailCodeTarget & { code: string }) => Promise<void>;
	loadPeople: () => Promise<OnboardingPerson[]>;
	setFollowing: (userId: string, isFollowing: boolean) => Promise<void>;
	finish: () => Promise<void>;
};

function messageFrom(value: unknown, fallback: string): string {
	return typeof value === "string" && value.trim() ? value : fallback;
}

/** Rows that don't have the expected shape are dropped one by one. */
function parseRows<T>(schema: z.ZodType<T>, rows: unknown): T[] {
	if (!Array.isArray(rows)) return [];
	return rows.flatMap((row) => {
		const parsed = schema.safeParse(row);
		return parsed.success ? [parsed.data] : [];
	});
}

async function loadDeck(signal: AbortSignal): Promise<OnboardingDeck> {
	const res = await fetch(new URL("/api/onboarding/deck", stillApiOrigin()), {
		credentials: "include",
		signal,
	});
	if (!res.ok) throw new Error("Couldn't load titles. Try again.");
	return deckSchema.parse(await res.json());
}

async function saveRatings(
	ratings: readonly OnboardingRating[],
): Promise<{ headline: string | null }> {
	const res = await fetch(new URL("/api/onboarding/taste", stillApiOrigin()), {
		method: "POST",
		credentials: "include",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			items: ratings.map(({ title, rating, liked }) => ({
				kind: title.kind,
				id: title.id,
				rating: Math.round(rating * 10),
				liked,
			})),
		}),
	});
	if (!res.ok) throw new Error("Couldn't save your ratings. Try again.");
	const saved = z
		.object({ failed: z.number(), headline: z.string().nullable() })
		.parse(await res.json());
	// Sending them all again is safe: titles already saved are only updated.
	if (saved.failed > 0) {
		throw new Error("Couldn't save all your ratings. Try again.");
	}
	return { headline: saved.headline?.trim() || null };
}

async function saveProfile({
	handle,
	displayName,
	region,
}: OnboardingProfileInput): Promise<void> {
	const res = await api.api.profiles.me.patch({
		handle,
		displayName,
		...(region
			? { preferences: { [PROFILE_PREF_CATALOG_TMDB_WATCH_REGION]: region } }
			: {}),
	});
	if (res.error) {
		throw new Error(
			messageFrom(res.error.value, "Couldn't save your profile. Try again."),
		);
	}
}

async function sendEmailCode({
	email,
	isNewAddress,
}: EmailCodeTarget): Promise<void> {
	const { error } = isNewAddress
		? await authClient.emailOtp.requestEmailChange({ newEmail: email })
		: await authClient.emailOtp.sendVerificationOtp({
				email,
				type: "email-verification",
			});
	if (error) throw new Error(sendConfirmCodeErrorMessage(error));
}

async function confirmEmail({
	email,
	code,
	isNewAddress,
}: EmailCodeTarget & { code: string }): Promise<void> {
	const { error } = isNewAddress
		? await authClient.emailOtp.changeEmail({ newEmail: email, otp: code })
		: await authClient.emailOtp.verifyEmail({ email, otp: code });
	if (error) throw new Error(confirmEmailErrorMessage(error));
}

export const liveOnboardingActions: OnboardingActions = {
	loadDeck,
	saveProfile,
	saveRatings,
	sendEmailCode,
	confirmEmail,
	uploadPortrait: async (file) => {
		await uploadProfileMeAsset("/api/profiles/me/avatar", file);
	},
	loadPeople: async () => {
		const { data } = await fetchTasteSuggestedPatrons();
		const rows = (data as { patrons?: unknown } | null)?.patrons;
		return parseRows(personSchema, rows).slice(0, PEOPLE_SHOWN);
	},
	setFollowing: async (userId, isFollowing) => {
		const res = await fetch(
			`${stillApiOrigin()}/api/follows/${encodeURIComponent(userId)}`,
			{ method: isFollowing ? "POST" : "DELETE", credentials: "include" },
		);
		if (!res.ok) {
			throw new Error(
				isFollowing
					? "Couldn't follow. Try again."
					: "Couldn't unfollow. Try again.",
			);
		}
	},
	finish: async () => {
		const res = await api.api.profiles.me.patch({ markOnboarded: true });
		if (res.error) throw new Error("Couldn't finish setup. Try again.");
		void authClient.getSession();
	},
};

function yearOf(date: string | null | undefined): number | null {
	const year = Number(date?.slice(0, 4));
	return year > 0 ? year : null;
}

function screenTitle(
	kind: "movie" | "tv",
	row: z.infer<typeof screenRowSchema>,
): OnboardingTitle[] {
	if (!row.poster_url) return [];
	return [
		{
			kind,
			id: row.id,
			title: row.title,
			year: yearOf(row.release_date ?? row.first_air_date),
			posterUrl: row.poster_url,
			genres: (row.genre_ids ?? []).map(String),
		},
	];
}

/** Films, shows and games for a search, taking turns, only ones with artwork. */
export async function searchOnboardingTitles(
	query: string,
	signal: AbortSignal,
	limit = 12,
): Promise<OnboardingTitle[]> {
	const [movies, shows, games] = await Promise.allSettled([
		fetchMoviesSearch(query, { signal }),
		fetchTvSearch(query, { signal }),
		fetchGamesSearch(query, { signal, limit: 6 }),
	]);
	const settled = [movies, shows, games];
	if (settled.every((r) => r.status === "rejected" || r.value.error)) {
		throw new Error("Couldn't search. Try again.");
	}
	const rowsOf = (result: (typeof settled)[number]) =>
		result.status === "fulfilled"
			? (result.value.data as { results?: unknown } | null)?.results
			: null;
	const lanes = [
		parseRows(screenRowSchema, rowsOf(movies)).flatMap((row) =>
			screenTitle("movie", row),
		),
		parseRows(screenRowSchema, rowsOf(shows)).flatMap((row) =>
			screenTitle("tv", row),
		),
		parseRows(gameRowSchema, rowsOf(games)).flatMap((row) =>
			row.coverUrl
				? [
						{
							kind: "game" as const,
							id: row.igdbId,
							title: row.title,
							year: null,
							posterUrl: row.coverUrl,
							genres: [],
						},
					]
				: [],
		),
	];
	const mixed = Array.from({ length: limit }, (_, row) =>
		lanes.flatMap((lane) => lane[row] ?? []),
	).flat();
	return rankByTitleMatch(mixed, query).slice(0, limit);
}
