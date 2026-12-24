import Image from "next/image";

import { WaxSeal } from "@/components/ui/wax-seal";
import {
	isTmdbCdnUrl,
	tmdbCorsSrc,
	tmdbCrossOrigin,
	tmdbPosterUrlFromPath,
} from "@/lib/tmdb-poster-url";
import { WAX_SEAL_PRESS_MS } from "@/lib/wax-seal";

import "./sealed-envelope.css";

/** Letter in, flap over, wax pressed, and a moment to look at it. */
export const ENVELOPE_SEAL_MS = 380 + WAX_SEAL_PRESS_MS + 270;
/** From the crack until the poster has settled. */
export const ENVELOPE_OPEN_MS = 1400;

const POSTER_SIZE = "w342";

const SEAL_STATE = {
	sealing: "pressing",
	sealed: "resting",
	opening: "broken",
} as const;

export function envelopePosterUrl(path: string | null): string | null {
	const url = tmdbPosterUrlFromPath(path, POSTER_SIZE);
	return url ? tmdbCorsSrc(url) : null;
}

/** An envelope with a poster inside, closed with the sender's initial in wax. */
export function SealedEnvelope({
	state,
	senderName,
	posterPath,
}: {
	state: keyof typeof SEAL_STATE;
	senderName: string;
	posterPath: string | null;
}) {
	const src = envelopePosterUrl(posterPath);
	return (
		<div aria-hidden className="envelope" data-state={state}>
			<div className="envelope-back" />
			<div className="envelope-letter relative">
				{src ? (
					<Image
						alt=""
						className="object-cover"
						crossOrigin={tmdbCrossOrigin(src)}
						fill
						loading="eager"
						sizes="168px"
						src={src}
						unoptimized={isTmdbCdnUrl(src)}
					/>
				) : null}
			</div>
			<div className="envelope-pocket" />
			<div className="envelope-flap" />
			<div className="envelope-seal">
				<WaxSeal name={senderName} size={84} state={SEAL_STATE[state]} />
			</div>
		</div>
	);
}
