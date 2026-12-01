/** YouTube watch, share, embed, or shorts id. Other hosts return null. */
export function youtubeVideoIdFromUrl(
	raw: string | null | undefined,
): string | null {
	const trimmed = raw?.trim();
	if (!trimmed) return null;
	try {
		const parsed = new URL(trimmed);
		const host = parsed.hostname.replace(/^www\./, "");
		if (host === "youtu.be") {
			const id = parsed.pathname.split("/").filter(Boolean)[0];
			return id && /^[\w-]{6,}$/.test(id) ? id : null;
		}
		if (
			host === "youtube.com" ||
			host === "m.youtube.com" ||
			host === "youtube-nocookie.com"
		) {
			const fromQuery = parsed.searchParams.get("v");
			if (fromQuery && /^[\w-]{6,}$/.test(fromQuery)) return fromQuery;
			const parts = parsed.pathname.split("/").filter(Boolean);
			const embedded =
				parts[0] === "embed" || parts[0] === "shorts" ? parts[1] : null;
			return embedded && /^[\w-]{6,}$/.test(embedded) ? embedded : null;
		}
	} catch {
		return null;
	}
	return null;
}

/** True when `trailerUrl` is a direct playable file — not a YouTube id or watch link. */
export function isDirectGameTrailerUrl(
	url: string | null | undefined,
): boolean {
	if (!url?.trim()) return false;
	const trimmed = url.trim();
	if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
		return false;
	}
	const lower = trimmed.toLowerCase();
	if (lower.includes("youtube.com") || lower.includes("youtu.be")) {
		return false;
	}
	try {
		const pathname = new URL(trimmed).pathname.toLowerCase();
		return (
			pathname.endsWith(".webm") ||
			pathname.endsWith(".mp4") ||
			pathname.endsWith(".m3u8")
		);
	} catch {
		return false;
	}
}
