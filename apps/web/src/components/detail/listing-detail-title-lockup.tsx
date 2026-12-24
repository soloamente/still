import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import type { ReactNode } from "react";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/** Floats the notice just above whatever box it is placed in, without taking up space. */
function LockupNotice({ notice }: { notice: ReactNode }) {
	if (!notice) return null;
	return (
		<div className="absolute bottom-full left-1/2 mb-3 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 justify-center">
			{notice}
		</div>
	);
}

/**
 * Detail title over the hero backdrop: the TMDb (film/TV) or Steam (game)
 * title logo when one exists, else a large Allo wordmark. The `h1` text stays for screen readers.
 *
 * The lockup reserves `--detail-hero-logo-h` so the title foot lands on the
 * art, but the art inside is often shorter (a wide logo, a one-line wordmark).
 * `notice` sits on the visible title, not on the top of that reserved box.
 */
export function ListingDetailTitleLockup({
	title,
	logoUrl,
	notice,
	className,
}: {
	title: string;
	logoUrl: string | null;
	/** "Coming soon" / "Not available yet" pill, just above the title art. */
	notice?: ReactNode;
	className?: string;
}) {
	if (logoUrl) {
		return (
			<div
				className={cn(
					"flex h-(--detail-hero-logo-h) w-full max-w-[min(100%,34rem)] items-end justify-center",
					className,
				)}
			>
				<h1 className="sr-only">{title}</h1>
				{/* Shrinks to the logo's drawn size, so the notice hugs its top edge. */}
				<div className="relative flex max-h-full min-h-0 max-w-full">
					<LockupNotice notice={notice} />
					<Image
						src={tmdbCorsSrc(logoUrl)}
						crossOrigin={tmdbCrossOrigin(logoUrl)}
						alt=""
						width={544}
						height={200}
						priority
						sizes="(min-width: 640px) 34rem, 90vw"
						className="h-auto max-h-(--detail-hero-logo-h) w-auto max-w-[min(calc(100vw-2rem),34rem)] object-contain object-bottom"
						// As-is: transparent title art degrades under the optimizer's q75 WebP.
						unoptimized
					/>
				</div>
			</div>
		);
	}

	return (
		<div
			className={cn(
				"flex min-h-(--detail-hero-logo-h) w-full items-end justify-center",
				className,
			)}
		>
			<div className="relative">
				<LockupNotice notice={notice} />
				<h1 className="text-balance font-sans font-semibold text-4xl leading-[1.02] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
					{title}
				</h1>
			</div>
		</div>
	);
}
