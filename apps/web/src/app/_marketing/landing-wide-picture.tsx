import Image from "next/image";

/**
 * A picture as wide as the page. The image optimizer stops at 1280px, which
 * looks soft on a large screen, so those get a ready-made 2560px file. Phones
 * and tablets keep the smaller optimized one.
 */
export function LandingWidePicture({
	src,
	wideSrc,
	sizes = "100vw",
	className,
}: {
	src: string;
	/** 2560px file in `public/landing/wide`, made from the same picture. */
	wideSrc: string;
	/** Width it is drawn at below 1024px; more than the screen when cropped tall. */
	sizes?: string;
	className?: string;
}) {
	return (
		<picture>
			<source media="(min-width: 1024px)" srcSet={wideSrc} />
			<Image src={src} alt="" fill sizes={sizes} className={className} />
		</picture>
	);
}
