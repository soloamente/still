"use client";

import {
	MovieDetailListTile,
	type MovieListForPageTab,
} from "@/components/movie/movie-detail-list-tile";

/** Public `games` lists that include this title — mirrors film detail lists. */
export function GameDetailPublicLists({
	lists,
}: {
	lists: MovieListForPageTab[];
}) {
	if (lists.length === 0) return null;
	return (
		<section className="flex flex-col gap-3">
			<h2 className="font-sans font-semibold text-foreground text-lg tracking-tight">
				On lists
			</h2>
			<ul className="flex flex-col gap-2">
				{lists.map((list) => (
					<li key={list.id}>
						<MovieDetailListTile list={list} countLabel="games" />
					</li>
				))}
			</ul>
		</section>
	);
}
