"use client";

import Image from "next/image";

import { logoDevCompanyNameLogoUrl } from "@/lib/logo-dev-company-logo-url";
import { openGameCompanySearch } from "@/lib/open-game-search";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

export type StudioMark = { id?: number; name: string; logoUrl: string | null };

function StudioLogo({ mark }: { mark: StudioMark }) {
	const src =
		mark.logoUrl ??
		logoDevCompanyNameLogoUrl(mark.name, {
			width: 240,
			height: 72,
			format: "png",
			theme: "dark",
			retina: true,
		});
	if (!src) {
		return <span className="text-muted-foreground text-sm">{mark.name}</span>;
	}
	return (
		<Image
			src={tmdbCorsSrc(src)}
			crossOrigin={tmdbCrossOrigin(src)}
			alt={mark.name}
			width={144}
			height={36}
			unoptimized
			className="h-9 w-auto max-w-36 object-contain"
		/>
	);
}

/** Studio credit under the title. A click searches that studio's games, like film studios do. */
export function GameStudioMarks({ marks }: { marks: readonly StudioMark[] }) {
	return (
		<div className="flex flex-wrap items-center justify-center gap-2">
			{marks.map((mark) => {
				const { id } = mark;
				return id != null ? (
					<button
						key={mark.name}
						type="button"
						onClick={() => openGameCompanySearch({ ...mark, id })}
						aria-label={`Search games from ${mark.name}`}
						className="rounded-2xl px-3 py-2 transition-colors focus-visible:shadow-[0_0_0_2px_var(--foreground)] focus-visible:outline-none [@media(hover:hover)]:hover:bg-background/60"
					>
						<StudioLogo mark={mark} />
					</button>
				) : (
					<span key={mark.name} className="px-3 py-2">
						<StudioLogo mark={mark} />
					</span>
				);
			})}
		</div>
	);
}
