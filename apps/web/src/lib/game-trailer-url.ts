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
		return pathname.endsWith(".webm") || pathname.endsWith(".mp4");
	} catch {
		return false;
	}
}
