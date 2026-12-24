import { cn } from "@still/ui/lib/utils";
import type { CSSProperties } from "react";

import { waxSealArtUrl, waxSealMark } from "@/lib/wax-seal";

import "./wax-seal.css";

/** Where each drop falls in from, in percent of its own size. */
const DROPS = [
	{ x: -110, y: -190 },
	{ x: 120, y: -230 },
	{ x: 20, y: -310 },
] as const;

function art(name: string): CSSProperties {
	return { backgroundImage: `url(${waxSealArtUrl(name)})` };
}

/**
 * A wax seal with the first letter of `name` pressed into it. `pressing` pours
 * the wax and brings a brass stamp down; `broken` cracks it in two. At rest it
 * is one still picture. Only transforms and opacity move.
 */
export function WaxSeal({
	name,
	state = "resting",
	size = 64,
	className,
}: {
	name: string;
	state?: "resting" | "pressing" | "broken";
	size?: number;
	className?: string;
}) {
	const mark = art(waxSealMark(name));
	return (
		<span
			aria-hidden
			className={cn("wax-seal", className)}
			data-state={state}
			style={{ width: size, height: size }}
		>
			{state === "pressing" ? (
				<>
					{DROPS.map((drop, index) => (
						<span
							className="wax-seal-drop"
							key={drop.x}
							style={
								{
									"--drop-x": `${drop.x}%`,
									"--drop-y": `${drop.y}%`,
									"--drop-delay": `${index * 70}ms`,
								} as CSSProperties
							}
						/>
					))}
					<span
						className="wax-seal-art wax-seal-poured"
						style={art("poured")}
					/>
				</>
			) : null}
			{state === "broken" ? (
				<>
					<span className="wax-seal-art wax-seal-left" style={mark} />
					<span className="wax-seal-art wax-seal-right" style={mark} />
				</>
			) : (
				<span className="wax-seal-art wax-seal-mark" style={mark} />
			)}
			{state === "pressing" ? (
				<span className="wax-seal-art wax-seal-stamp" style={art("stamp")} />
			) : null}
		</span>
	);
}
