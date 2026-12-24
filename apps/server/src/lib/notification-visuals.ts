import type { StaffRole } from "@still/auth/permissions";
import {
	db,
	listingQuote,
	movie,
	profile,
	quoteSubmission,
	tv,
	user,
} from "@still/db";
import type { PlanTierId } from "@still/plans";
import { eq, inArray } from "drizzle-orm";

import {
	fetchPatronAvatarBadgeMaps,
	patronAvatarBadgeFields,
} from "./patron-avatar-badge";
import { readAvatarIsAnimatedPref } from "./profile-media";

/** What an inbox row needs to draw itself: who, about which title, which line. */
export type NotificationVisual = {
	actor?: {
		handle: string;
		displayName: string;
		image: string | null;
		avatarIsAnimated: boolean;
		planTier: PlanTierId;
		staffRole: StaffRole | null;
	};
	listing?: { title: string; posterPath: string | null };
	quote?: string;
};

export type NotificationVisualRefs = {
	actorId: string | null;
	movieId: number | null;
	tvId: number | null;
	quoteId: string | null;
	submissionId: string | null;
};

type NotificationLike = { kind: string; payload: unknown };

const text = (value: unknown): string | null =>
	typeof value === "string" && value.length > 0 ? value : null;
const id = (value: unknown): number | null =>
	typeof value === "number" && Number.isInteger(value) && value > 0
		? value
		: null;

/** The rows a notification points at. Sensitive sends never name their title. */
export function notificationVisualRefs(
	row: NotificationLike,
): NotificationVisualRefs {
	const p = (row.payload ?? {}) as Record<string, unknown>;
	const hidesTitle = p.sensitive === true;
	const tmdbId = id(p.tmdbId);
	const movieId = id(p.movieId) ?? (p.mediaKind === "movie" ? tmdbId : null);
	const tvId = id(p.tvId) ?? (p.mediaKind === "tv" ? tmdbId : null);
	const isQuote = row.kind.startsWith("quote.submission.");
	return {
		actorId: text(p.fromUserId) ?? text(p.patronUserId),
		movieId: hidesTitle ? null : movieId,
		tvId: hidesTitle ? null : tvId,
		quoteId: isQuote ? text(p.quoteId) : null,
		submissionId: isQuote ? text(p.submissionId) : null,
	};
}

const unique = <T>(values: readonly (T | null)[]): T[] => [
	...new Set(values.filter((value): value is T => value !== null)),
];

async function loadActors(
	ids: string[],
): Promise<Map<string, NotificationVisual["actor"]>> {
	if (ids.length === 0) return new Map();
	const [rows, badges] = await Promise.all([
		db
			.select({
				userId: profile.userId,
				handle: profile.handle,
				displayName: profile.displayName,
				preferences: profile.preferences,
				image: user.image,
			})
			.from(profile)
			.innerJoin(user, eq(user.id, profile.userId))
			.where(inArray(profile.userId, ids)),
		fetchPatronAvatarBadgeMaps(ids),
	]);
	return new Map(
		rows.map((row) => {
			const { planTier, staffRole } = patronAvatarBadgeFields(
				row.userId,
				badges,
			);
			return [
				row.userId,
				{
					handle: row.handle,
					displayName: row.displayName,
					image: row.image,
					avatarIsAnimated: readAvatarIsAnimatedPref(row.preferences),
					planTier,
					staffRole,
				},
			];
		}),
	);
}

type ListingRow = {
	id: number;
	title: string;
	posterPath: string | null;
	adult: boolean;
};

/** Adult titles keep their name but not their artwork. */
const listingMap = (
	rows: ListingRow[],
): Map<number, NotificationVisual["listing"]> =>
	new Map(
		rows.map((row) => [
			row.id,
			{ title: row.title, posterPath: row.adult ? null : row.posterPath },
		]),
	);

async function loadListings(movieIds: number[], tvIds: number[]) {
	const [movies, shows] = await Promise.all([
		movieIds.length === 0
			? []
			: db
					.select({
						id: movie.tmdbId,
						title: movie.title,
						posterPath: movie.posterPath,
						adult: movie.adult,
					})
					.from(movie)
					.where(inArray(movie.tmdbId, movieIds)),
		tvIds.length === 0
			? []
			: db
					.select({
						id: tv.tmdbId,
						title: tv.title,
						posterPath: tv.posterPath,
						adult: tv.adult,
					})
					.from(tv)
					.where(inArray(tv.tmdbId, tvIds)),
	]);
	return { movies: listingMap(movies), shows: listingMap(shows) };
}

async function loadQuotes(quoteIds: string[], submissionIds: string[]) {
	const [published, submitted] = await Promise.all([
		quoteIds.length === 0
			? []
			: db
					.select({ id: listingQuote.id, body: listingQuote.body })
					.from(listingQuote)
					.where(inArray(listingQuote.id, quoteIds)),
		submissionIds.length === 0
			? []
			: db
					.select({ id: quoteSubmission.id, body: quoteSubmission.body })
					.from(quoteSubmission)
					.where(inArray(quoteSubmission.id, submissionIds)),
	]);
	return new Map([...submitted, ...published].map((q) => [q.id, q.body]));
}

/**
 * Adds `payload.visual` to inbox rows as they are read, so notifications sent
 * before this existed get their portrait, poster and quote too.
 */
export async function withNotificationVisuals<Row extends NotificationLike>(
	rows: Row[],
): Promise<Row[]> {
	const refs = rows.map(notificationVisualRefs);
	const [actors, listings, quotes] = await Promise.all([
		loadActors(unique(refs.map((ref) => ref.actorId))),
		loadListings(
			unique(refs.map((ref) => ref.movieId)),
			unique(refs.map((ref) => ref.tvId)),
		),
		loadQuotes(
			unique(refs.map((ref) => ref.quoteId)),
			unique(refs.map((ref) => ref.submissionId)),
		),
	]);
	return rows.map((row, index) => {
		const ref = refs[index] as NotificationVisualRefs;
		const visual: NotificationVisual = {
			actor: actors.get(ref.actorId ?? ""),
			listing:
				listings.movies.get(ref.movieId ?? 0) ??
				listings.shows.get(ref.tvId ?? 0),
			quote:
				quotes.get(ref.quoteId ?? "") ?? quotes.get(ref.submissionId ?? ""),
		};
		return { ...row, payload: { ...(row.payload as object), visual } };
	});
}
