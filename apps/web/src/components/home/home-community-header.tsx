import type { ReactNode } from "react";

/**
 * Community page head — centred title, one-line subtitle, and the section tabs
 * (Ranks · Lists · Reviews · Activity) under it. Community opens from the header
 * globe, so the page names itself instead of borrowing the category pill.
 * On wide screens the open tab's own choice sits left of the tabs and the
 * period right of them; narrower screens put both on one line underneath.
 */
export function HomeCommunityHeader({
	tabs,
	leading,
	trailing,
}: {
	tabs: ReactNode;
	/** The open tab's own choice, e.g. Films · Shows or Latest · Top rated. */
	leading?: ReactNode;
	/** Period window (Week · Month · Year · All time) — right end of the tab row. */
	trailing?: ReactNode;
}) {
	return (
		<header className="flex flex-col items-center gap-6 px-2 pt-10 pb-4 text-center sm:px-4 sm:pt-14">
			<div className="flex flex-col items-center gap-1.5">
				<h1 className="font-medium text-4xl text-foreground tracking-tight sm:text-5xl">
					Community
				</h1>
				<p className="text-muted-foreground text-sm sm:text-base">
					Community creations and leaderboards
				</p>
			</div>
			<div className="flex w-full flex-col items-center gap-3 xl:grid xl:grid-cols-[1fr_auto_1fr]">
				<div className="flex max-w-full justify-center xl:col-start-2 xl:row-start-1">
					{tabs}
				</div>
				<div className="flex max-w-full flex-wrap items-center justify-center gap-2 xl:contents">
					<div className="max-w-full empty:hidden xl:col-start-1 xl:row-start-1 xl:justify-self-start">
						{leading}
					</div>
					<div className="max-w-full empty:hidden xl:col-start-3 xl:row-start-1 xl:justify-self-end">
						{trailing}
					</div>
				</div>
			</div>
		</header>
	);
}
