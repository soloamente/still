"use client";

// TEMPORARY: a place to try the toasts while their design is being agreed.
import { useTheme } from "next-themes";

import { APP_THEMES } from "@/lib/app-themes";
import { toast } from "@/lib/toast";

const poster = (path: string) => `https://image.tmdb.org/t/p/w500${path}`;
const DUNE = {
	title: "Dune: Part Two",
	posterUrl: poster("/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg"),
};
const SPIRITED = {
	title: "Spirited Away",
	posterUrl: poster("/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg"),
};
const PARASITE = {
	title: "Parasite",
	posterUrl: poster("/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg"),
};
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

const TRIES: Record<string, () => unknown> = {
	"Log with a score": () =>
		toast.success("Added to your diary", { art: DUNE, score: 8.7 }),
	Watchlist: () =>
		toast.success("Added to your watchlist", {
			art: SPIRITED,
			icon: "bookmark",
		}),
	Favorite: () =>
		toast.success("Added to favorites", { art: PARASITE, icon: "heart" }),
	"Add to list": () =>
		toast.success("Added to Rainy Sundays", {
			art: SPIRITED,
			action: { label: "View list", href: "/toast-lab?list" },
		}),
	"Remove, then undo": () =>
		toast.undoable("Removed from your watchlist", {
			undo: () => wait(500),
			undone: "Back on your watchlist",
			art: DUNE,
			isRemoval: true,
		}),
	"Copy link": () => toast.success("Link copied", { icon: "link" }),
	"Long title": () =>
		toast.success("Added to Films I keep meaning to rewatch", {
			art: {
				...DUNE,
				title:
					"Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb",
			},
			action: { label: "View list", href: "/toast-lab?list" },
		}),
	Upload: () =>
		toast.promise(() => wait(1800), {
			loading: "Uploading your cover",
			success: "Cover saved",
			error: "Couldn't upload",
		}),
	Error: () => toast.error("Couldn't save your region. Try again."),
	"Error with retry": () =>
		toast.error("Couldn't publish your review", {
			action: { label: "Retry", onClick: () => wait(700) },
		}),
	Badge: () =>
		toast.success("Badge unlocked: Night Owl", {
			description: "Logged ten films after midnight.",
		}),
	"Three at once": () => {
		toast.success("Added to your watchlist", {
			art: SPIRITED,
			icon: "bookmark",
		});
		toast.success("Link copied", { icon: "link" });
		toast.success("Added to your diary", { art: DUNE, score: 9 });
	},
};

export default function ToastLabPage() {
	const { setTheme } = useTheme();
	return (
		<main className="flex min-h-svh flex-col items-center gap-10 bg-card px-4 pt-20">
			<h1 className="font-semibold text-2xl">Try the toasts</h1>
			{[
				TRIES,
				Object.fromEntries(
					Object.entries(APP_THEMES).map(([id, theme]) => [
						theme.label,
						() => setTheme(id),
					]),
				),
			].map((group, index) => (
				<div
					key={index === 0 ? "toasts" : "themes"}
					className="flex max-w-2xl flex-wrap justify-center gap-2"
				>
					{Object.entries(group).map(([label, run]) => (
						<button
							key={label}
							type="button"
							onClick={() => run()}
							className="h-11 rounded-full bg-background px-5 font-medium text-sm active:scale-[0.97]"
						>
							{label}
						</button>
					))}
				</div>
			))}
		</main>
	);
}
