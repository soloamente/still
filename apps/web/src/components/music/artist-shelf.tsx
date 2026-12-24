"use client";

import { useState } from "react";

import { AlbumGrid } from "@/components/music/album-grid";
import { SectionTitle } from "@/components/music/music-detail-sections";
import { ShowAllButton } from "@/components/music/show-all-button";
import type { AlbumCard } from "@/lib/music/music-types";

/** Two rows on a wide screen. */
const FIRST_COUNT = 12;

/** One kind of release, newest first. */
export function ArtistShelf({
	title,
	releases,
	withType = false,
}: {
	title: string;
	releases: AlbumCard[];
	/** Says "EP" or "Single" where a shelf holds both. */
	withType?: boolean;
}) {
	const [isLong, setIsLong] = useState(false);
	if (releases.length === 0) return null;
	return (
		<section aria-label={title}>
			<SectionTitle className="mb-3 px-4">{title}</SectionTitle>
			<AlbumGrid
				albums={isLong ? releases : releases.slice(0, FIRST_COUNT)}
				withType={withType}
			/>
			{!isLong && releases.length > FIRST_COUNT ? (
				<ShowAllButton onClick={() => setIsLong(true)} className="mt-5 ml-4">
					Show all {releases.length}
				</ShowAllButton>
			) : null}
		</section>
	);
}
