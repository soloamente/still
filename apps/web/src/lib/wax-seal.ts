/** How long the press takes, from the first drop to the stamp lifting away. */
export const WAX_SEAL_PRESS_MS = 1100;

const ART_PATH = "/wax-seal";
/** What a name in another script gets. */
const FALLBACK_MARK = "star";

/** The art for a name: its first letter or digit, without accents. */
export function waxSealMark(name: string): string {
	const first = name
		.normalize("NFD")
		.replace(/[^\p{L}\p{N}]/gu, "")
		.charAt(0)
		.toLowerCase();
	return /^[a-z0-9]$/.test(first) ? first : FALLBACK_MARK;
}

export function waxSealArtUrl(name: string): string {
	return `${ART_PATH}/${name}.webp`;
}

/** Fetches and decodes the pictures ahead of time, so the press starts complete. */
export async function preloadWaxSeal(name: string): Promise<void> {
	await Promise.allSettled(
		[waxSealMark(name), "poured", "stamp"].map((art) => {
			const image = new Image();
			image.src = waxSealArtUrl(art);
			return image.decode();
		}),
	);
}
