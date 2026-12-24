"use client";

import { useState } from "react";

import { Chevron } from "@/components/link-previews/image-picker";
import { ScaledFrame } from "@/components/link-previews/scaled-frame";
import { sourceUrl } from "@/components/link-previews/tool-api";
import type { ToolPage } from "@/components/link-previews/tool-state";
import { systemForTemplate } from "@/lib/link-previews/definition-hash";
import {
	LINK_PREVIEW_TEMPLATE_NAMES,
	type LinkPreviewTemplateName,
} from "@/lib/link-previews/template-names";
import {
	LINK_PREVIEW_TEMPLATES,
	LinkPreviewFrame,
} from "@/lib/link-previews/templates";
import {
	isSingleImage,
	type LinkPreviewEntry,
	type LinkPreviewSystem,
	resolveEntryLayout,
} from "@/lib/link-previews/types";

const NEUTRAL_SAMPLE: LinkPreviewEntry = {
	id: "sample",
	path: "/",
	title: "Your page title",
	group: "Pages",
	theme: "light",
	image: null,
	version: null,
	savedHash: null,
};

/** First Type and image page with a single image; else the first page; else neutral content. */
export function samplePage(pages: ToolPage[]): LinkPreviewEntry {
	const withImage = pages.find(
		({ entry }) =>
			resolveEntryLayout(entry) === "type-and-image" &&
			isSingleImage(entry.image),
	);
	return withImage?.entry ?? pages[0]?.entry ?? NEUTRAL_SAMPLE;
}

function promptText(registryPath: string | null): string {
	const where =
		registryPath ?? "the file that defines the share image templates";
	return `I want a new share image template for this site.

What I want: [Describe it: where the title and image go, the colors, the type, anything else.]

Read the comment at the top of ${where} first. It explains how templates work and the rules to keep. Add mine there as a new template, and don't change the existing ones. It will appear in the Template gallery of the Link Previews tool.`;
}

async function copyText(text: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
	} catch {
		const area = document.createElement("textarea");
		area.value = text;
		area.style.position = "fixed";
		area.style.opacity = "0";
		document.body.appendChild(area);
		area.select();
		document.execCommand("copy");
		area.remove();
	}
}

type TemplateViewProps = {
	pages: ToolPage[];
	baseSystem: LinkPreviewSystem;
	template: LinkPreviewTemplateName;
	color: string | undefined;
	registryPath: string | null;
	onTemplate: (name: LinkPreviewTemplateName) => void;
	onColor: (color: string) => void;
};

export function TemplateView({
	pages,
	baseSystem,
	template,
	color,
	registryPath,
	onTemplate,
	onColor,
}: TemplateViewProps) {
	const [isCopied, setIsCopied] = useState(false);
	const sample = samplePage(pages);
	const prompt = promptText(registryPath);
	const [before, after] = prompt.split(/\[Describe it:[^\]]*\]/);
	const slot = prompt.match(/\[Describe it:[^\]]*\]/)?.[0] ?? "";
	const shownColor = (color ?? "#000000").toUpperCase();

	return (
		<div className="lp-gallery">
			{LINK_PREVIEW_TEMPLATE_NAMES.map((name) => {
				const definition = LINK_PREVIEW_TEMPLATES[name];
				const isCurrent = name === template;
				const system = systemForTemplate(baseSystem, name, color);
				return (
					<figure
						key={name}
						className="lp-card"
						data-current={isCurrent ? "true" : undefined}
					>
						<ScaledFrame>
							<LinkPreviewFrame
								entry={sample}
								system={system}
								resolveSrc={sourceUrl}
							/>
						</ScaledFrame>
						<figcaption className="lp-card-caption">
							<span className="lp-card-path">{definition.label}</span>
							<span className="lp-card-trailing">
								{definition.uses.color ? (
									<span className="lp-color-pill">
										<span
											className="lp-color-dot"
											style={{ background: shownColor }}
										/>
										{shownColor}
										<Chevron />
										<input
											type="color"
											aria-label={`${definition.label} background color`}
											value={(color ?? "#000000").toLowerCase()}
											onChange={(event) => onColor(event.target.value)}
										/>
									</span>
								) : null}
								{isCurrent ? <span className="lp-current">Current</span> : null}
							</span>
						</figcaption>
						<button
							type="button"
							className="lp-card-button"
							aria-pressed={isCurrent}
							onClick={() => onTemplate(name)}
						>
							<span className="lp-sr">
								{isCurrent
									? `${definition.label}, the current template`
									: `Use ${definition.label} for every page`}
							</span>
						</button>
					</figure>
				);
			})}
			<figure className="lp-card">
				<div className="lp-prompt-tile">
					<p className="lp-prompt-text">
						{before}
						<span className="lp-prompt-slot">{slot}</span>
						{after}
					</p>
					<button
						type="button"
						className="lp-quiet"
						onClick={async () => {
							await copyText(prompt);
							setIsCopied(true);
							setTimeout(() => setIsCopied(false), 1600);
						}}
					>
						{isCopied ? "Copied" : "Copy prompt"}
					</button>
				</div>
				<figcaption className="lp-card-caption">
					<span className="lp-card-path">Make your own</span>
				</figcaption>
			</figure>
		</div>
	);
}
