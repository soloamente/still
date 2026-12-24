import { cn } from "@still/ui/lib/utils";
import Image from "next/image";

const TILE_CLASS =
	"relative block shrink-0 overflow-hidden bg-card transition-[filter] duration-300 ease-out motion-reduce:transition-none";
const FRAME_CLASS = "flex w-24 shrink-0 items-center justify-center gap-1";

/** Your portrait as a visitor first sees it. */
export function PortraitPreview({
	src,
	on,
}: {
	src: string | null;
	on: boolean;
}) {
	return (
		<span aria-hidden className={cn(FRAME_CLASS, "max-sm:hidden")}>
			<span
				className={cn(TILE_CLASS, "size-14 rounded-full", on && "grayscale")}
			>
				<Image
					src={src ?? "/landing/community/cinephiles/3.jpg"}
					alt=""
					fill
					unoptimized={Boolean(src)}
					sizes="56px"
					className="object-cover"
				/>
			</span>
		</span>
	);
}

function PreviewTrio({
	images,
	tileClassName,
	isGray,
}: {
	images: readonly string[];
	tileClassName: string;
	isGray: (index: number) => boolean;
}) {
	return (
		<span aria-hidden className={cn(FRAME_CLASS, "max-sm:hidden")}>
			{images.map((src, index) => (
				<span
					key={src}
					className={cn(
						TILE_CLASS,
						tileClassName,
						isGray(index) && "grayscale",
					)}
				>
					<Image src={src} alt="" fill sizes="32px" className="object-cover" />
				</span>
			))}
		</span>
	);
}

/** Three posters with the middle one pointed at. */
export function PosterNeighborsPreview({ on }: { on: boolean }) {
	return (
		<PreviewTrio
			images={[
				"/landing/shelf/games/1.jpg",
				"/landing/shelf/games/2.jpg",
				"/landing/shelf/games/3.jpg",
			]}
			tileClassName="h-11 w-7.5 rounded-md nth-2:scale-112"
			isGray={(index) => on && index !== 1}
		/>
	);
}

/** Cast portraits at rest. */
export function CastPreview({ on }: { on: boolean }) {
	return (
		<PreviewTrio
			images={[
				"/landing/community/cinephiles/2.jpg",
				"/landing/community/anime-lovers/3.jpg",
				"/landing/community/series-bingers/5.jpg",
			]}
			tileClassName="h-10 w-7.5 rounded-lg"
			isGray={() => on}
		/>
	);
}
