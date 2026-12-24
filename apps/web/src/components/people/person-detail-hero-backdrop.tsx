import Image from "next/image";

import {
	isTmdbCdnUrl,
	tmdbCorsSrc,
	tmdbCrossOrigin,
} from "@/lib/tmdb-poster-url";

/**
 * Full-bleed art behind the person hero: the person in one of their films
 * (a landscape still), else their portrait — dimmed and dissolving into the
 * card under the name. Sits at the top of the detail card, behind the hero.
 */
export function PersonDetailHeroBackdrop({ src }: { src: string | null }) {
	if (!src) return null;

	return (
		<div
			aria-hidden
			className="pointer-events-none absolute inset-x-0 top-0 h-[min(44rem,85svh)] overflow-hidden rounded-t-[inherit]"
		>
			<div className="absolute inset-0 [mask-image:linear-gradient(180deg,#000_0%,#000_40%,rgb(0_0_0/0.5)_68%,transparent_100%)]">
				<Image
					src={tmdbCorsSrc(src)}
					alt=""
					fill
					priority
					sizes="100vw"
					className="object-cover object-[50%_30%] opacity-35"
					unoptimized={isTmdbCdnUrl(src)}
					crossOrigin={tmdbCrossOrigin(src)}
				/>
			</div>
		</div>
	);
}
