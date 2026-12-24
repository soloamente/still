import type React from "react";

/** Solid bookmark — pair with `bookmark` outline for inactive vs active (header **Saved** on `/saved`). */
function IconBookmarkFilled({
	size = "20px",
	...props
}: React.SVGProps<SVGSVGElement> & { size?: string }) {
	return (
		<svg
			aria-label="Bookmark"
			xmlns="http://www.w3.org/2000/svg"
			width={size}
			height={size}
			viewBox="0 0 20 20"
			{...props}
		>
			<path
				d="m15,17l-5-3.5-5,3.5V5c0-1.1046.8954-2,2-2h6c1.1046,0,2,.8954,2,2v12Z"
				fill="currentColor"
				stroke="currentColor"
				strokeLinejoin="round"
				strokeWidth="2"
			/>
		</svg>
	);
}

export default IconBookmarkFilled;
