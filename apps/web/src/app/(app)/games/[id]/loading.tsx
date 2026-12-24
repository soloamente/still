import { MovieDetailViewLoading } from "@/components/movie/movie-detail-view-loading";

/**
 * Route loader for `/games/[id]` — the detail skeleton (same shell as film/TV),
 * not the `/games` poster wall, so the clicked cover morphs into the card.
 */
export default function GameDetailLoading() {
	return <MovieDetailViewLoading />;
}
