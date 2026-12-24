import { cn } from "@still/ui/lib/utils";
import type { ReactNode } from "react";

/** Line above a taste hero's title: the mark, **Today’s pick**, then why it was picked. */
export function TasteHeroReason({
	isTodayPick,
	className,
	children,
}: {
	isTodayPick: boolean;
	className?: string;
	children: ReactNode;
}) {
	return (
		<p
			className={cn(
				"flex text-balance text-pure-white/75 text-xs tracking-wide max-sm:flex-col max-sm:items-center max-sm:gap-1 sm:inline-flex sm:items-center sm:gap-2 sm:text-sm",
				className,
			)}
		>
			<span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 18 18"
					width="18"
					height="18"
					className="size-4 shrink-0 text-pure-white sm:size-5"
					aria-hidden
				>
					<title>Taste match</title>
					<path
						d="m16.6094,7.5176c-.001,0-.001-.0005-.001-.0005-.8115-1.4336-3.1787-4.7671-7.6084-4.7671S2.2031,6.0835,1.3906,7.5176c-.5244.9282-.5244,2.0366.001,2.9653.8125,1.4336,3.1797,4.7671,7.6084,4.7671s6.7959-3.3335,7.6094-4.7676c.5244-.9282.5244-2.0366,0-2.9648Z"
						fill="currentColor"
						opacity="0.4"
					/>
					<path
						d="m11.9805,8.2861l-1.7139-.5527-.5527-1.7139c-.0996-.3096-.3887-.5195-.7139-.5195s-.6143.21-.7139.5195l-.5527,1.7139-1.7139.5527c-.3096.1001-.5195.3882-.5195.7139s.21.6138.5195.7139l1.7139.5527.5527,1.7139c.0996.3096.3887.5195.7139.5195s.6143-.21.7139-.5195l.5527-1.7139,1.7139-.5527c.3096-.1001.5195-.3882.5195-.7139s-.21-.6138-.5195-.7139Z"
						fill="currentColor"
					/>
				</svg>
				{isTodayPick ? (
					<span className="font-semibold text-pure-white">Today’s pick</span>
				) : null}
			</span>
			{isTodayPick ? (
				<span aria-hidden className="hidden sm:inline">
					·
				</span>
			) : null}
			{children}
		</p>
	);
}
