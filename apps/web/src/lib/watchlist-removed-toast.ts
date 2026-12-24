import { postWatchlistAdd } from "@/lib/still-api-fetch";
import { toast } from "@/lib/toast";

interface WatchlistRemovedToastArgs {
	media: { movieId: number } | { tvId: number };
	title?: string | null;
	posterUrl?: string | null;
	/** Runs once the title is saved again, to bring the page back in step. */
	onRestored: () => void;
}

/** Says a title left the watchlist and offers to put it back. */
export function showWatchlistRemovedToast({
	media,
	title,
	posterUrl,
	onRestored,
}: WatchlistRemovedToastArgs): void {
	const name = title?.trim();
	toast.undoable("Removed from your watchlist", {
		undo: async () => {
			const result = await postWatchlistAdd(media);
			if (!result.ok) throw new Error("Watchlist restore failed");
			onRestored();
		},
		undone: "Back on your watchlist",
		failed: "Couldn't put it back on your watchlist. Try again.",
		art: name ? { title: name, posterUrl } : undefined,
		isRemoval: true,
	});
}
