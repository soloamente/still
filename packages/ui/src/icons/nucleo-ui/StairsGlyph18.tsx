import type { SVGProps } from "react";

export type StairsGlyph18Props = SVGProps<SVGSVGElement> & {
	size?: number | string;
};

export function StairsGlyph18({ size = 18, ...props }: StairsGlyph18Props) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width={size}
			height={size}
			viewBox="0 0 18 18"
			{...props}
		>
			<path
				d="m15.25,2h-4.5c-.4141,0-.75.3359-.75.75v3.25h-3.25c-.4141,0-.75.3359-.75.75v3.25h-3.25c-.4141,0-.75.3359-.75.75v4.5c0,.4141.3359.75.75.75h12.5c.4141,0,.75-.3359.75-.75V2.75c0-.4141-.3359-.75-.75-.75Z"
				strokeWidth={0}
				fill="currentColor"
			/>
		</svg>
	);
}
