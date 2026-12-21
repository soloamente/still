"use client";

import { Button } from "@ui-sdk/react/button";
import { useState } from "react";

import type { CloseUpView } from "@/lib/close-up";

export function CloseUpStill({
	src,
	view,
}: {
	src: string;
	view: CloseUpView;
}) {
	const [attempt, setAttempt] = useState(0);
	const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
	const { x, y, size } = view.rect;

	return (
		<div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-background">
			{state === "failed" ? (
				<div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
					<p className="text-muted-foreground text-sm">
						We couldn't load the picture.
					</p>
					<Button
						className="min-h-11 rounded-full bg-card px-5 font-medium text-sm"
						onClick={() => {
							setState("loading");
							setAttempt((n) => n + 1);
						}}
					>
						Try again
					</Button>
				</div>
			) : (
				// biome-ignore lint/performance/noImgElement: the optimizer would keep a resized copy of the still.
				<img
					key={attempt}
					// A cached image can finish before React attaches `onLoad`.
					ref={(node) => {
						if (node?.complete && node.naturalWidth > 0) setState("ready");
					}}
					src={src}
					alt={view.description}
					draggable={false}
					onLoad={() => setState("ready")}
					onError={() => setState("failed")}
					className="absolute inset-0 size-full origin-top-left select-none object-cover transition-[transform,opacity] duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
					style={{
						opacity: state === "ready" ? 1 : 0,
						transform: `scale(${1 / size}) translate(${-x * 100}%, ${-y * 100}%)`,
					}}
				/>
			)}
		</div>
	);
}
