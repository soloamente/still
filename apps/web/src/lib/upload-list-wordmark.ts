import { env } from "@still/env/web";

/** Raster formats the API accepts for wordmarks (SVG is rejected server-side). */
export const LIST_WORDMARK_ACCEPT =
	"image/png,image/webp,image/avif,image/jpeg,image/gif";

async function readUploadError(res: Response): Promise<string> {
	try {
		const body = (await res.json()) as { error?: string; hint?: string };
		return body.hint ?? body.error ?? `Upload failed (${res.status})`;
	} catch {
		return `Upload failed (${res.status})`;
	}
}

/** Upload premium title art for a list the signed-in patron owns. */
export async function uploadListWordmark(
	listId: string,
	file: File,
): Promise<string> {
	const form = new FormData();
	form.append("file", file);
	const res = await fetch(
		new URL(
			`/api/lists/${encodeURIComponent(listId)}/wordmark`,
			env.NEXT_PUBLIC_SERVER_URL,
		),
		{ method: "POST", body: form, credentials: "include" },
	);
	if (!res.ok) throw new Error(await readUploadError(res));
	const data = (await res.json()) as { wordmarkImageUrl?: string | null };
	if (!data.wordmarkImageUrl)
		throw new Error("Upload succeeded but no wordmark was saved");
	return data.wordmarkImageUrl;
}

/** Remove the list wordmark so the text title shows again. */
export async function clearListWordmark(listId: string): Promise<void> {
	const res = await fetch(
		new URL(
			`/api/lists/${encodeURIComponent(listId)}`,
			env.NEXT_PUBLIC_SERVER_URL,
		),
		{
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ wordmarkImageUrl: null }),
			credentials: "include",
		},
	);
	if (!res.ok) throw new Error(await readUploadError(res));
}
