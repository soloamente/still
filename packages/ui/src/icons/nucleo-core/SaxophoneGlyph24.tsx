import type { SVGProps } from "react";

export type SaxophoneGlyph24Props = SVGProps<SVGSVGElement> & {
	size?: number | string;
};

export function SaxophoneGlyph24({
	size = 24,
	...props
}: SaxophoneGlyph24Props) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width={size}
			height={size}
			viewBox="0 0 24 24"
			{...props}
		>
			<path
				fillRule="evenodd"
				clipRule="evenodd"
				d="M5 8H9V10H5V8Z"
				fill="currentColor"
				data-color="color-2"
			/>{" "}
			<path
				fillRule="evenodd"
				clipRule="evenodd"
				d="M5 12H9V14H5V12Z"
				fill="currentColor"
				data-color="color-2"
			/>{" "}
			<path
				fillRule="evenodd"
				clipRule="evenodd"
				d="M5 16H9V18H5V16Z"
				fill="currentColor"
				data-color="color-2"
			/>{" "}
			<path
				d="M4 4C4.07468 2.33055 5.41201 1 7.09989 1C9.25833 1 11.0471 2.67351 11.1907 4.82717L11.8692 15.0044C11.9065 15.5646 12.3719 16 12.9334 16C13.5225 16 14 15.5225 14 14.9334V7.77682L23.901 13.4345L22.2071 14.5638C21.7393 14.8757 21.4431 15.3874 21.4057 15.9485C21.1411 19.9166 17.8453 23 13.8684 23H13.7164C9.45477 23 6.95703 19.5452 6.95703 15.2836V6H4.09989H2V4.82717L4 4Z"
				fill="currentColor"
			/>
		</svg>
	);
}
