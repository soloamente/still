/**
 * Template names and the controls each one uses. Plain module (no React, no DOM) so the
 * save endpoint can validate names and read `uses.color` for the definition hash.
 * Add a template here and in `templates.tsx` together.
 */

export interface LinkPreviewTemplateUses {
	theme: boolean;
	image: boolean;
	color: boolean;
}

export const LINK_PREVIEW_TEMPLATE_USES = {
	plate: { theme: true, image: true, color: false },
	poster: { theme: false, image: false, color: true },
	inset: { theme: true, image: true, color: false },
} as const satisfies Record<string, LinkPreviewTemplateUses>;

export type LinkPreviewTemplateName = keyof typeof LINK_PREVIEW_TEMPLATE_USES;

export const LINK_PREVIEW_TEMPLATE_NAMES = Object.keys(
	LINK_PREVIEW_TEMPLATE_USES,
) as LinkPreviewTemplateName[];

export const DEFAULT_LINK_PREVIEW_TEMPLATE: LinkPreviewTemplateName = "plate";

export function isLinkPreviewTemplateName(
	name: unknown,
): name is LinkPreviewTemplateName {
	return (
		typeof name === "string" && Object.hasOwn(LINK_PREVIEW_TEMPLATE_USES, name)
	);
}

/** An unknown or missing name falls back to the default template. */
export function resolveTemplateName(name: unknown): LinkPreviewTemplateName {
	return isLinkPreviewTemplateName(name) ? name : DEFAULT_LINK_PREVIEW_TEMPLATE;
}

export function templateUses(name: unknown): LinkPreviewTemplateUses {
	return LINK_PREVIEW_TEMPLATE_USES[resolveTemplateName(name)];
}
