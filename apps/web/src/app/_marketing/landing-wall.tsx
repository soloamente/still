import { LANDING_WALL } from "./landing-content";
import { LandingCover } from "./landing-cover";
import { LANDING_BODY_CLASS, LANDING_HEADING_CLASS } from "./landing-section";

import "./landing-wall.css";

/** Every interest side by side, in two rows that slide with the scroll. */
export function LandingWall() {
	return (
		<section
			aria-labelledby="landing-wall-heading"
			className="overflow-x-clip pt-20 pb-16 sm:pt-28 sm:pb-24"
		>
			<div className="flex flex-col items-center px-4 text-center">
				<h2 id="landing-wall-heading" className={LANDING_HEADING_CLASS}>
					{LANDING_WALL.heading}
				</h2>
				<p className={LANDING_BODY_CLASS}>{LANDING_WALL.body}</p>
			</div>
			<div className="mt-12 flex flex-col gap-3 sm:mt-16 sm:gap-4">
				{LANDING_WALL.rows.map((row, index) => (
					<div
						key={row[0].item.title}
						data-reverse={index % 2 === 1 ? "" : undefined}
						className="landing-wall-row flex w-max gap-3 sm:gap-4"
					>
						<WallCovers row={row} />
						{/* Wide screens outrun one set of covers. */}
						<WallCovers row={row} isRepeat />
					</div>
				))}
			</div>
		</section>
	);
}

function WallCovers({
	row,
	isRepeat = false,
}: {
	row: (typeof LANDING_WALL.rows)[number];
	isRepeat?: boolean;
}) {
	return (
		<ul aria-hidden={isRepeat || undefined} className="flex gap-3 sm:gap-4">
			{row.map(({ item }) => (
				<li key={item.title} className="w-[clamp(8.67rem,13.33vw,16.67rem)]">
					<LandingCover
						item={item}
						isDecorative={isRepeat}
						sizes="(min-width: 640px) 16.67rem, 9rem"
					/>
				</li>
			))}
		</ul>
	);
}
