"use client";

import {
	type CSSProperties,
	type HTMLAttributes,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";

import { LINK_PREVIEW_FRAME_WIDTH } from "@/lib/link-previews/types";

type ScaledFrameProps = HTMLAttributes<HTMLDivElement> & {
	children: ReactNode;
	isDropping?: boolean;
};

/** A 1200×630 layer scaled to the box's width (measured, hidden until the first measure). */
export function ScaledFrame({
	children,
	isDropping,
	...rest
}: ScaledFrameProps) {
	const boxRef = useRef<HTMLDivElement>(null);
	const [scale, setScale] = useState<number | null>(null);

	useEffect(() => {
		const box = boxRef.current;
		if (!box) return;
		const observer = new ResizeObserver(([item]) => {
			if (item) setScale(item.contentRect.width / LINK_PREVIEW_FRAME_WIDTH);
		});
		observer.observe(box);
		return () => observer.disconnect();
	}, []);

	const layerStyle = {
		transform: `scale(${scale ?? 1})`,
		visibility: scale === null ? "hidden" : "visible",
		"--frame-scale": String(scale ?? 1),
	} as CSSProperties;

	return (
		<div
			ref={boxRef}
			className="lp-frame"
			data-dropping={isDropping ? "true" : undefined}
			{...rest}
		>
			<div className="lp-frame-layer" style={layerStyle}>
				{children}
			</div>
		</div>
	);
}
