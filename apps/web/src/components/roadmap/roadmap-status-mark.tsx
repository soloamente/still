import { cn } from "@still/ui/lib/utils";

import { ROADMAP_STATUS_LABELS, type RoadmapStatus } from "@/lib/roadmap";

const TONE_CLASS: Record<RoadmapStatus, string> = {
	exploring: "text-[#c9b3f2]",
	planned: "text-[#a6c1f0]",
	in_progress: "text-[#f3bd72]",
	released: "text-[#86d3a6]",
};

/** Bars on the timeline: white text on each passes 4.5:1. */
export const ROADMAP_BAR_CLASS: Record<RoadmapStatus, string> = {
	exploring: "bg-[#54447a]",
	planned: "bg-[#3b5079]",
	in_progress: "bg-[#80500f]",
	released: "bg-[#2b6045]",
};

/** A circle that fills up as work gets closer: dashed, ring, half, tick. */
export function RoadmapStatusIcon({
	status,
	className,
}: {
	status: RoadmapStatus;
	className?: string;
}) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 16 16"
			className={cn("size-4 shrink-0", className)}
			fill="none"
			stroke="currentColor"
			strokeWidth="1.75"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<circle
				cx="8"
				cy="8"
				r="6.1"
				strokeDasharray={status === "exploring" ? "2.4 3.99" : undefined}
				fill={status === "released" ? "currentColor" : undefined}
			/>
			{status === "in_progress" ? (
				<path
					d="M8 4.6a3.4 3.4 0 0 1 0 6.8Z"
					fill="currentColor"
					stroke="none"
				/>
			) : null}
			{status === "released" ? (
				<path d="m5.4 8.2 1.8 1.8 3.4-3.9" stroke="#1c1c1c" />
			) : null}
		</svg>
	);
}

export function RoadmapStatusMark({
	status,
	className,
}: {
	status: RoadmapStatus;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 whitespace-nowrap font-medium",
				className,
			)}
		>
			<RoadmapStatusIcon status={status} className={TONE_CLASS[status]} />
			{ROADMAP_STATUS_LABELS[status]}
		</span>
	);
}
