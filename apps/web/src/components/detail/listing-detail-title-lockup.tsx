import { cn } from "@still/ui/lib/utils";
import Image from "next/image";

/**
 * Detail title over the hero backdrop: the TMDb (film/TV) or Steam (game)
 * title logo when one exists, else a large Allo wordmark. The `h1` text stays for screen readers.
 */
export function ListingDetailTitleLockup({
	title,
	logoUrl,
	className,
}: {
	title: string;
	logoUrl: string | null;
	className?: string;
}) {
	if (logoUrl) {
		return (
			<div
				className={cn(
					"relative h-(--detail-hero-logo-h) w-full max-w-[min(100%,34rem)]",
					className,
				)}
			>
				<h1 className="sr-only">{title}</h1>
				<Image
					src={logoUrl}
					alt=""
					fill
					priority
					sizes="(min-width: 640px) 34rem, 90vw"
					className="object-contain object-bottom"
					// TMDb logos use the optimizer; Steam game logos load as-is.
					unoptimized={!logoUrl.includes("image.tmdb.org")}
				/>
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
			<h1 className="text-balance font-sans font-semibold text-4xl leading-[1.02] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
				{title}
			</h1>
		</div>
	);
}
