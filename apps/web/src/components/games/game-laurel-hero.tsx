import IconPatronScoreLeafLeft from "@still/ui/icons/patron-score-leaf-left";
import IconPatronScoreLeafRight from "@still/ui/icons/patron-score-leaf-right";
import type { ReactNode } from "react";

const LAUREL_CLASS = "h-14 w-auto shrink-0 text-foreground/45 sm:h-20";

/** Mobbin-awards headline: laurels around a small label, big title, quiet caption. */
export function GameLaurelHero({
	eyebrow,
	title,
	caption,
	action,
}: {
	eyebrow: ReactNode;
	title: ReactNode;
	caption?: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div className="flex flex-col items-center text-center">
			<div className="flex items-center gap-3 sm:gap-5">
				<IconPatronScoreLeafLeft className={LAUREL_CLASS} aria-hidden />
				<div className="flex min-w-0 flex-col items-center">
					<p className="flex items-center gap-1.5 font-medium text-muted-foreground text-sm">
						{eyebrow}
					</p>
					<div className="mt-1 text-balance font-semibold text-3xl text-foreground tracking-tight sm:text-5xl">
						{title}
					</div>
				</div>
				<IconPatronScoreLeafRight className={LAUREL_CLASS} aria-hidden />
			</div>
			{caption ? (
				<p className="mt-3 max-w-md text-balance text-muted-foreground text-sm leading-relaxed">
					{caption}
				</p>
			) : null}
			{action ? <div className="mt-5">{action}</div> : null}
		</div>
	);
}
