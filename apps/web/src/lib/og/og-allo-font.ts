/**
 * Allo for Satori share cards. The `allo-font` package ships only woff2, which Satori
 * can't read, so the static OTFs from the Allo 1.0.3 release live in `./fonts/`
 * (SIL Open Font License 1.1, see `./fonts/OFL.txt`). Loaded once per server instance;
 * on failure the card renders with Satori's built-in font rather than failing.
 */

export interface OgFont {
	name: string;
	data: ArrayBuffer;
	weight: 500 | 600;
	style: "normal";
}

let pending: Promise<OgFont[]> | null = null;

async function readFont(file: URL): Promise<ArrayBuffer> {
	const res = await fetch(file);
	if (!res.ok) throw new Error(`font ${res.status}`);
	return res.arrayBuffer();
}

/** Allo Medium (label) and SemiBold (title) for `ImageResponse({ fonts })`. */
export function loadOgAlloFonts(): Promise<OgFont[]> {
	if (!pending) {
		pending = Promise.all([
			readFont(new URL("./fonts/Allo-Medium.otf", import.meta.url)),
			readFont(new URL("./fonts/Allo-SemiBold.otf", import.meta.url)),
		])
			.then(([medium, semiBold]): OgFont[] => [
				{ name: "Allo", data: medium, weight: 500, style: "normal" },
				{ name: "Allo", data: semiBold, weight: 600, style: "normal" },
			])
			.catch(() => {
				pending = null;
				return [];
			});
	}
	return pending;
}
