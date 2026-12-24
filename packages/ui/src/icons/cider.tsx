import type React from "react";

/** Cider's mark: play in a ring on its pink disc (from patron-provided asset). */
function IconCider({
	size = 18,
	...props
}: React.SVGProps<SVGSVGElement> & { size?: number | string }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width={size}
			height={size}
			viewBox="43 50 909 909"
			{...props}
			aria-hidden={props["aria-hidden"] ?? true}
		>
			<title>Cider</title>
			<circle cx="497.5" cy="504.5" r="454.5" fill="#FF2654" />
			<circle
				cx="497.5"
				cy="504.5"
				r="287.5"
				fill="none"
				stroke="#161616"
				strokeWidth="53"
			/>
			<path
				d="M434.5 422.5 577 504.5 434.5 586.5Z"
				fill="#161616"
				stroke="#161616"
				strokeWidth="17"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

export default IconCider;
