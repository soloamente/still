"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { PersonCreditPortrait } from "@/components/movie/person-credit-portrait";
import { openPersonFilmography } from "@/components/movie/person-filmography-drawer";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { type FamiliarFace, familiarFaceLine } from "@/lib/familiar-face-line";
import {
	announceMovieDetailSectionsChanged,
	MOVIE_DETAIL_SECTION,
} from "@/lib/movie-detail-sections";

async function fetchFaces(
	listingKind: "movie" | "tv",
	tmdbId: number,
): Promise<FamiliarFace[]> {
	const id = String(tmdbId);
	const res =
		listingKind === "movie"
			? await api.api.movies({ id })["familiar-faces"].get()
			: await api.api.tv({ id })["familiar-faces"].get();
	if (res.error || !res.data) return [];
	return (res.data as { people?: FamiliarFace[] }).people ?? [];
}

function FaceCard({ face }: { face: FamiliarFace }) {
	const posters = face.seen.filter((title) => title.posterPath);
	return (
		<button
			type="button"
			onClick={() =>
				openPersonFilmography({
					personId: face.id,
					name: face.name,
					profilePath: face.profilePath,
					roleHint: face.role || undefined,
					roleKind: face.role === "Director" ? "crew" : "cast",
				})
			}
			className="flex h-full w-full min-w-0 items-center gap-4 rounded-3xl bg-background p-3 text-left transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card [@media(hover:hover)]:hover:opacity-85"
		>
			<span className="h-24 w-16 shrink-0 overflow-hidden rounded-2xl bg-card">
				<PersonCreditPortrait
					name={face.name}
					profilePath={face.profilePath}
					sizes="64px"
				/>
			</span>
			<span className="min-w-0 flex-1">
				<span className="block truncate font-medium text-foreground">
					{face.name}
				</span>
				<span className="mt-1 line-clamp-2 text-pretty text-muted-foreground text-sm leading-snug">
					{familiarFaceLine(face)}
				</span>
			</span>
			{posters.length > 0 ? (
				<span className="hidden shrink-0 -space-x-5 min-[420px]:flex">
					{posters.map((title) => (
						<Image
							key={`${title.kind}:${title.tmdbId}`}
							src={`https://image.tmdb.org/t/p/w154${title.posterPath}`}
							alt=""
							width={44}
							height={66}
							unoptimized
							className="h-[66px] w-11 rounded-lg bg-card object-cover"
						/>
					))}
				</span>
			) : null}
		</button>
	);
}

/** Answers "where do I know them from?" from the viewer's own diary. */
export function FamiliarFacesSection({
	listingKind,
	tmdbId,
}: {
	listingKind: "movie" | "tv";
	tmdbId: number;
}) {
	const { data: session } = authClient.useSession();
	const isSignedIn = Boolean(session?.user);
	const [faces, setFaces] = useState<FamiliarFace[]>([]);

	useEffect(() => {
		if (!isSignedIn) {
			setFaces([]);
			return;
		}
		let isCancelled = false;
		fetchFaces(listingKind, tmdbId)
			.then((people) => {
				if (!isCancelled) setFaces(people);
			})
			.catch((err) => {
				// An extra: without it the page still answers everything else.
				console.warn("[familiar-faces] load failed", err);
			});
		return () => {
			isCancelled = true;
		};
	}, [isSignedIn, listingKind, tmdbId]);

	const isVisible = faces.length > 0;
	// biome-ignore lint/correctness/useExhaustiveDependencies: tell the legend after the section appears or goes.
	useEffect(() => {
		announceMovieDetailSectionsChanged();
	}, [isVisible]);
	if (!isVisible) return null;

	return (
		<MovieDetailBodySection
			id={MOVIE_DETAIL_SECTION.faces}
			title="Faces you know"
		>
			<ul className="mx-auto grid w-full max-w-4xl gap-3 md:grid-cols-2">
				{faces.map((face) => (
					<li key={face.id} className="min-w-0">
						<FaceCard face={face} />
					</li>
				))}
			</ul>
		</MovieDetailBodySection>
	);
}
