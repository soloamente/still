"use client";

import { useEffect, useRef } from "react";

import {
	ENVELOPE_SEAL_MS,
	SealedEnvelope,
} from "@/components/recommend/sealed-envelope";

/** The recommendation is on its way: seal it, then hand back. */
export function RecommendationSentStage({
	recipientName,
	senderName,
	posterPath,
	onDone,
}: {
	recipientName: string;
	senderName: string;
	posterPath: string | null;
	onDone: () => void;
}) {
	const doneRef = useRef(onDone);
	doneRef.current = onDone;
	useEffect(() => {
		const timer = setTimeout(() => doneRef.current(), ENVELOPE_SEAL_MS);
		return () => clearTimeout(timer);
	}, []);
	return (
		<div className="flex flex-col items-center gap-2 pt-12 pb-6">
			<SealedEnvelope
				posterPath={posterPath}
				senderName={senderName}
				state="sealing"
			/>
			<p
				className="text-balance text-center font-semibold text-foreground text-xl tracking-tight"
				role="status"
			>
				Sent to {recipientName}
			</p>
		</div>
	);
}
