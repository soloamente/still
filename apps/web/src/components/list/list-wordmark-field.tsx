"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import { Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { PlanFeatureGate } from "@/components/plans/plan-feature-gate";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { errorCopy } from "@/lib/error-copy";
import { listWordmarkImageProxyUrl } from "@/lib/list-cover-image";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { toast } from "@/lib/toast";
import {
	clearListWordmark,
	LIST_WORDMARK_ACCEPT,
	uploadListWordmark,
} from "@/lib/upload-list-wordmark";

/**
 * Premium title art for a list (Immersed `list_covers` perk). Shelf cards show the
 * wordmark instead of the text title; the text title stays for search and a11y.
 */
export function ListWordmarkField({
	listId,
	wordmarkUrl,
	onChange,
}: {
	listId: string;
	/** Current proxied wordmark, or `null` when the list shows its text title. */
	wordmarkUrl: string | null;
	onChange: (nextUrl: string | null) => void;
}) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [busy, setBusy] = useState(false);

	async function handleFile(file: File) {
		setBusy(true);
		try {
			await uploadListWordmark(listId, file);
			// New cache key so the proxy URL busts any cached earlier upload.
			onChange(listWordmarkImageProxyUrl(listId, Date.now()));
			toast.success("Wordmark updated");
		} catch (error) {
			toast.error(errorCopy(error, "Couldn't upload wordmark"));
		} finally {
			setBusy(false);
		}
	}

	async function handleRemove() {
		setBusy(true);
		try {
			await clearListWordmark(listId);
			onChange(null);
			toast.success("Wordmark removed");
		} catch (error) {
			toast.error(errorCopy(error, "Couldn't remove wordmark"));
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="space-y-2">
			<p className="text-center text-muted-foreground text-xs">
				Title wordmark
			</p>
			<PlanFeatureGate featureKey="list_covers">
				<div className="flex flex-col items-center gap-3 rounded-2xl bg-background p-4">
					<div className="grid h-20 w-full place-items-center">
						{wordmarkUrl ? (
							// biome-ignore lint/performance/noImgElement: proxied private asset, any aspect ratio
							<img
								src={tmdbCorsSrc(wordmarkUrl)}
								crossOrigin={tmdbCrossOrigin(wordmarkUrl)}
								alt="Current list wordmark"
								className="max-h-20 max-w-[80%] object-contain"
							/>
						) : (
							<p className="text-pretty text-center text-muted-foreground text-sm">
								Upload a transparent PNG to replace the text title on your list
								card.
							</p>
						)}
					</div>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							variant="secondary"
							size="pill"
							disabled={busy}
							onClick={() => inputRef.current?.click()}
						>
							{busy ? (
								<Loader2 className="size-3.5 animate-spin" aria-hidden />
							) : null}
							{wordmarkUrl ? "Replace" : "Upload wordmark"}
						</Button>
						{wordmarkUrl ? (
							<Button
								type="button"
								variant="ghost"
								size="pill"
								disabled={busy}
								className={cn(
									"bg-card text-muted-foreground",
									DETAIL_CANVAS_ON_CARD_HOVER_CLASS,
								)}
								onClick={() => void handleRemove()}
							>
								Remove
							</Button>
						) : null}
					</div>
					<input
						ref={inputRef}
						type="file"
						accept={LIST_WORDMARK_ACCEPT}
						className="sr-only"
						tabIndex={-1}
						aria-hidden
						onChange={(event) => {
							const file = event.target.files?.[0];
							event.target.value = "";
							if (file) void handleFile(file);
						}}
					/>
				</div>
			</PlanFeatureGate>
		</div>
	);
}
