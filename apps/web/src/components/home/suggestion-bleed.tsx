import type { CSSProperties, ReactNode } from "react";

/**
 * Lets a row of suggestion cards reach both edges of the screen by taking back
 * the page gutter `AppShell` puts on `#main-content`. Isolated, so the colour
 * behind the row paints over the page and not under it.
 */
export function SuggestionBleed({ children }: { children: ReactNode }) {
	return (
		<div
			className="isolate min-w-0"
			style={{ "--bleed": "15px" } as CSSProperties}
		>
			{children}
		</div>
	);
}
