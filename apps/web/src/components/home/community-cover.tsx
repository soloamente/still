import { cn } from "@still/ui/lib/utils";
import Image from "next/image";

import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/** Film, show, game or list art that fills its positioned parent. */
export function CommunityCover({
	src,
	alt = "",
	sizes,
	className,
	priority = false,
}: {
	src: string;
	alt?: string;
	sizes: string;
	className?: string;
	priority?: boolean;
}) {
	return (
		<Image
			src={tmdbCorsSrc(src)}
			alt={alt}
			fill
			sizes={sizes}
			priority={priority}
			// TMDb, IGDB and the list cover proxy already serve sized files.
			unoptimized
			crossOrigin={tmdbCrossOrigin(src)}
			className={cn("object-cover", className)}
		/>
	);
}
