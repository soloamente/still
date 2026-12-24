import { cn } from "@still/ui/lib/utils";

import { LandingExtensionNotice } from "@/app/_marketing/landing-extension-notice";
import { COMPANION_EXAMPLE, COMPANION_NOTICE } from "@/lib/companion-page-copy";
import {
	companionCountdownProgress,
	companionMinutesLeft,
	companionStageAt,
} from "@/lib/companion-player";

/** The eye is the extension's own mark (`watch-toast-view.ts`). */
const EYE_PATH =
	"m17.511,8.196c-.877-1.562-3.365-5.196-7.511-5.196s-6.634,3.634-7.496,5.17c-.663,1.103-.668,2.525-.016,3.633.663,1.251,3.107,5.196,7.512,5.196,4.146,0,6.634-3.634,7.496-5.17.668-1.111.668-2.548.015-3.634Zm-7.511,4.804c-1.657,0-3-1.343-3-3s1.343-3,3-3,3,1.343,3,3-1.343,3-3,3Z";
const HOURGLASS_PATH =
	"M4 2h12a1 1 0 1 1 0 2h-.55l-.1 1.5a5 5 0 0 1-1.6 3.4L12.55 10l1.2 1.1a5 5 0 0 1 1.6 3.4l.1 1.5H16a1 1 0 1 1 0 2H4a1 1 0 1 1 0-2h.55l.1-1.5a5 5 0 0 1 1.6-3.4L7.45 10l-1.2-1.1a5 5 0 0 1-1.6-3.4L4.55 4H4a1 1 0 0 1 0-2Z";

/** Slides in from the right edge, as it does over a real player. */
const ARRIVE_CLASS =
	"transition-[opacity,transform] duration-200 ease-out starting:translate-x-3 starting:scale-[0.96] starting:opacity-0 motion-reduce:transition-opacity motion-reduce:starting:translate-x-0 motion-reduce:starting:scale-100";
const PILL_CLASS =
	"relative flex max-w-full items-center gap-2 rounded-full bg-[#2e2e30] py-2.5 pr-3.5 pl-2.5 font-sans font-semibold text-[0.9375rem] text-white leading-snug tracking-[-0.01em] tabular-nums";

/** The notice the extension shows at this second. */
export function CompanionNotice({
	positionSec,
	onRate,
}: {
	positionSec: number;
	onRate: (rating: number) => void;
}) {
	const { title, episode, durationSec } = COMPANION_EXAMPLE;
	const stage = companionStageAt(positionSec, durationSec);

	switch (stage) {
		case "watching":
			return (
				<p key="watching" className={cn(PILL_CLASS, ARRIVE_CLASS)}>
					<Mark path={EYE_PATH} className="size-6 text-[#3dcc7a]" />
					<span className="shrink-0">Watching</span>
					<span className="truncate">{title}</span>
					<span className="shrink-0 font-medium text-[#9a9a9e]">{episode}</span>
				</p>
			);
		case "countdown":
			return (
				<p key="countdown" className={cn(PILL_CLASS, ARRIVE_CLASS)}>
					<CountdownRing
						progress={companionCountdownProgress(positionSec, durationSec)}
					/>
					<Mark path={HOURGLASS_PATH} className="size-5 text-[#e8a854]" />
					{COMPANION_NOTICE.countdown}
					<span className="rounded-full bg-[#3a3a3c] px-2 py-1 text-[0.8125rem] leading-none">
						{companionMinutesLeft(positionSec, durationSec)}
					</span>
				</p>
			);
		case "logged":
			return (
				<LandingExtensionNotice
					key="logged"
					status={`Logged ${episode}`}
					ask={COMPANION_NOTICE.ask}
					dismiss={COMPANION_NOTICE.dismiss}
					save={COMPANION_NOTICE.save}
					onRate={onRate}
					className={cn(ARRIVE_CLASS, "lg:max-w-[25rem] lg:p-5")}
				/>
			);
		default: {
			const unreachable: never = stage;
			return unreachable;
		}
	}
}

/** Cuts the middle out, so only a 2px ring is left. */
const RING_MASK =
	"linear-gradient(#fff 0 0) content-box exclude, linear-gradient(#fff 0 0)";

/** The extension fills this ring as the log gets closer. */
function CountdownRing({ progress }: { progress: number }) {
	return (
		<span
			aria-hidden
			style={{
				background: `conic-gradient(#e8a854 ${progress}turn, transparent ${progress}turn)`,
				mask: RING_MASK,
			}}
			className="pointer-events-none absolute inset-0 rounded-full p-0.5"
		/>
	);
}

function Mark({ path, className }: { path: string; className: string }) {
	return (
		<svg
			viewBox="0 0 20 20"
			fill="currentColor"
			aria-hidden="true"
			className={cn("shrink-0", className)}
		>
			<path d={path} />
		</svg>
	);
}
