import { cn } from "@still/ui/lib/utils";
import type { CSSProperties } from "react";

const TONE_COLOR = {
	warning: "var(--color-desert-orange)",
	error: "var(--destructive)",
	neutral: "var(--foreground)",
} as const;

export type EdgeAuraTone = keyof typeof TONE_COLOR;

/**
 * A glow that breathes inward from the edge of the box it is placed in, then
 * fades; nothing spills outside the box. It plays once on mount: change its
 * `key` to play it again. The parent needs a position (`relative`, `fixed`…),
 * and corners follow the parent's own radius.
 *
 * Three still layers swell out of step, so the light drifts from corner to
 * corner without anything travelling along the edge. Only opacity animates.
 * With reduced motion the glow just fades in and out.
 */
export function EdgeAura({
	tone = "neutral",
	color = TONE_COLOR[tone],
	breaths = 2,
	breathMs = 1700,
	size = 56,
	className,
}: {
	tone?: EdgeAuraTone;
	/** Any CSS colour. Wins over `tone`. */
	color?: string;
	/** `Infinity` keeps it breathing. */
	breaths?: number;
	breathMs?: number;
	/** How far the glow reaches in from the edge, in pixels. */
	size?: number;
	className?: string;
}) {
	const isEndless = !Number.isFinite(breaths);
	const style = {
		"--edge-aura-color": color,
		"--edge-aura-size": `${size}px`,
		"--edge-aura-breath": `${breathMs}ms`,
		"--edge-aura-breaths": isEndless ? "infinite" : breaths,
		"--edge-aura-total": `${isEndless ? 0 : breaths * breathMs}ms`,
	} as CSSProperties;

	return (
		<div
			aria-hidden
			className={cn("edge-aura", isEndless && "is-endless", className)}
			style={style}
		>
			{["is-whole", "is-rising", "is-falling"].map((layer) => (
				<div key={layer} className={cn("edge-aura-layer", layer)}>
					<div className="edge-aura-glow" />
				</div>
			))}
		</div>
	);
}
