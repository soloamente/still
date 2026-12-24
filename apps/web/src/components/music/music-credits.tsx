"use client";

import { useWordmark } from "@/components/music/music-wordmark";
import type { ArtistAbout, ArtistPhoto } from "@/lib/music/music-types";

export const CREDITS_LINE_CLASS =
	"flex flex-wrap justify-center gap-x-4 gap-y-1";
const CREDIT_LINK_CLASS =
	"rounded-sm underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-foreground [@media(hover:hover)]:hover:underline";

function Credit({ url, text }: { url: string; text: string }) {
	return (
		<a
			href={url}
			target="_blank"
			rel="noreferrer"
			className={CREDIT_LINK_CLASS}
		>
			{text}
		</a>
	);
}

/** The licences ask for the author, the licence and a way back to the picture. */
function PictureCredit({
	what,
	picture,
}: {
	what: string;
	picture: ArtistPhoto;
}) {
	const by = [picture.author, picture.license].filter(Boolean).join(", ");
	return (
		<Credit url={picture.pageUrl} text={by ? `${what}: ${by}` : `${what}`} />
	);
}

/** Only when the logo is on the page: a name in type needs no credit. */
export function LogoCredit({ mark }: { mark: ArtistPhoto | null }) {
	const shown = useWordmark(mark?.url ?? null);
	return shown && mark ? <PictureCredit what="Logo" picture={mark} /> : null;
}

/** Everything an artist's page borrows from Wikimedia. */
export function ArtistCredits({ about }: { about: ArtistAbout }) {
	return (
		<>
			{about.photo ? (
				<PictureCredit
					what={about.banner ? "Portrait" : "Photo"}
					picture={about.photo}
				/>
			) : null}
			{about.banner ? (
				<PictureCredit
					what={about.photo ? "Banner" : "Photo"}
					picture={about.banner}
				/>
			) : null}
			<LogoCredit mark={about.logo} />
			{about.bio ? (
				<Credit url={about.bio.url} text="Text: Wikipedia, CC BY-SA 4.0" />
			) : null}
		</>
	);
}
