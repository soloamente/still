"use client";

import { ScaledFrame } from "@/components/link-previews/scaled-frame";
import { StatusDot } from "@/components/link-previews/sidebar";
import { sourceUrl } from "@/components/link-previews/tool-api";
import type {
	PageStatus,
	ToolPage,
	VideoMap,
} from "@/components/link-previews/tool-state";
import { LinkPreviewFrame } from "@/lib/link-previews/templates";
import type { LinkPreviewSystem } from "@/lib/link-previews/types";

type AllViewProps = {
	pages: ToolPage[];
	statuses: Record<string, PageStatus>;
	videos: VideoMap;
	system: LinkPreviewSystem;
	onOpen: (id: string) => void;
};

export function AllView({
	pages,
	statuses,
	videos,
	system,
	onOpen,
}: AllViewProps) {
	return (
		<div className="lp-grid">
			{pages.map(({ entry }) => {
				const status = statuses[entry.id] ?? "draft";
				return (
					<figure key={entry.id} className="lp-card">
						<ScaledFrame>
							<LinkPreviewFrame
								entry={entry}
								system={system}
								resolveSrc={sourceUrl}
							/>
						</ScaledFrame>
						<figcaption className="lp-card-caption">
							<span className="lp-card-path">{entry.path}</span>
							{videos[entry.id] ? <span>Video</span> : null}
							<StatusDot status={status} />
						</figcaption>
						<button
							type="button"
							className="lp-card-button"
							onClick={() => onOpen(entry.id)}
						>
							<span className="lp-sr">Edit {entry.path}</span>
						</button>
					</figure>
				);
			})}
		</div>
	);
}
