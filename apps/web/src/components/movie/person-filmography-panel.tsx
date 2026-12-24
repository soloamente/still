"use client";

import { Loader2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DetailDrawerScrollBody } from "@/components/movie/detail-drawer-scroll-body";
import { PersonCreditPortrait } from "@/components/movie/person-credit-portrait";
import { PersonFilmographyGrid } from "@/components/movie/person-filmography-grid";
import { SheetScrollScrims } from "@/components/movie/sheet-scroll-scrims";
import { PersonDetailFavoriteActions } from "@/components/people/person-detail-favorite-actions";
import {
	type PersonFilmographyPayload,
	type PersonFilmographySeed,
	splitPersonBiography,
} from "@/lib/person-filmography";
import { fetchPersonFilmography } from "@/lib/still-api-fetch";
import { useCastCrewMonochromeOnHover } from "@/lib/use-cast-crew-monochrome-pref";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";

/** "film" / "show" / "game" from the page the sheet opened on. */
function titleNounForPath(pathname: string): string {
	if (pathname.startsWith("/tv/")) return "show";
	if (pathname.startsWith("/games/")) return "game";
	if (pathname.startsWith("/movies/")) return "film";
	return "title";
}

/**
 * "Acting as [Ashwatthama] in this film" / "Worked as [Director] on this
 * show" — the role in a pill, framed by the page the sheet opened from.
 */
function PersonRoleLine({
	role,
	kind,
	pathname,
}: {
	role: string;
	kind: PersonFilmographySeed["roleKind"];
	pathname: string;
}) {
	const noun = titleNounForPath(pathname);
	const isCrew = kind === "crew";
	return (
		<p className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-muted-foreground text-sm">
			<span>{isCrew ? "Worked as" : "Acting as"}</span>
			<span className="max-w-full truncate rounded-full bg-background px-3.5 py-1.5 font-medium text-foreground">
				{role}
			</span>
			<span>
				{isCrew ? "on" : "in"} this {noun}
			</span>
		</p>
	);
}

/**
 * One person's sheet — laid out like a Mobbin Awards entry: a centred
 * portrait, the role, a short centred bio lead (up to three lines), Favorite
 * + Notify, then the full film + TV catalogue. Photos, facts and the full
 * biography live on the person's full page.
 * Used by the global filmography sheet and the nested cast & crew sheet.
 */
export function PersonFilmographyPanel({
	seed,
	active,
	nested = false,
	onNameVisibleChange,
}: {
	seed: PersonFilmographySeed;
	active: boolean;
	nested?: boolean;
	/** Whether the name heading is on screen — the handle-row name shows when it is not. */
	onNameVisibleChange?: (visible: boolean) => void;
}) {
	const scrollRef = useRef<HTMLDivElement>(null);
	const pathname = usePathname() ?? "";
	const nameRef = useRef<HTMLHeadingElement>(null);

	const contentKey = `${seed.personId}:${seed.roleHint ?? ""}`;
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		scrollRef,
		active,
		contentKey,
	);

	const [payload, setPayload] = useState<PersonFilmographyPayload | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!active) return;

		let cancelled = false;
		setLoading(true);
		setError(null);
		setPayload(null);

		void fetchPersonFilmography(seed.personId)
			.then((res) => {
				if (cancelled) return;
				const data = res.data as PersonFilmographyPayload | null;
				if (!data || res.error) {
					setError("Couldn't load filmography.");
					setPayload(null);
					return;
				}
				if (data.code === "TMDB_UNCONFIGURED") {
					setError(data.hint ?? "TMDb is not configured on the server.");
					setPayload(null);
					return;
				}
				setPayload(data);
			})
			.catch(() => {
				if (!cancelled) setError("Couldn't load filmography.");
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});

		return () => {
			cancelled = true;
		};
	}, [active, seed.personId]);

	const person = payload?.person;
	const displayName = person?.name ?? seed.name;
	const knownFor = person?.knownForDepartment?.trim();
	const filmography = payload?.filmography ?? [];
	const monochromeOnHover = useCastCrewMonochromeOnHover();
	const { lead } = splitPersonBiography(person?.biography);
	useEffect(() => {
		const root = scrollRef.current;
		const heading = nameRef.current;
		if (!active || !onNameVisibleChange || !root || !heading) return;
		const observer = new IntersectionObserver(
			([entry]) => onNameVisibleChange(entry?.isIntersecting ?? true),
			{ root, threshold: 0 },
		);
		observer.observe(heading);
		return () => {
			observer.disconnect();
			onNameVisibleChange(true);
		};
	}, [active, onNameVisibleChange]);

	return (
		<div className="relative isolate flex min-h-0 w-full flex-1 flex-col">
			<DetailDrawerScrollBody scrollRef={scrollRef} nested={nested}>
				<div className="mx-auto w-full max-w-4xl pb-6">
					{/* Hero — the portrait as the centrepiece, like Mobbin's app shot. */}
					<header className="mx-auto flex max-w-2xl flex-col items-center pt-2 text-center">
						<div className="relative aspect-[2/3] w-40 overflow-hidden rounded-[1.75rem] bg-background shadow-mobbin-xl sm:w-48">
							<PersonCreditPortrait
								name={displayName}
								profilePath={person?.profilePath ?? seed.profilePath}
								grayscale={monochromeOnHover}
								sizes="192px"
							/>
						</div>
						{knownFor ? (
							<p className="mt-6 font-medium text-muted-foreground text-xs uppercase tracking-[0.14em]">
								{knownFor}
							</p>
						) : null}
						<h2
							ref={nameRef}
							className="mt-2 text-balance font-semibold text-3xl text-foreground tracking-tight sm:text-4xl"
						>
							{displayName}
						</h2>
						{seed.roleHint ? (
							<PersonRoleLine
								role={seed.roleHint}
								kind={seed.roleKind}
								pathname={pathname}
							/>
						) : null}
					</header>

					{loading ? (
						<div
							className="flex justify-center py-16"
							role="status"
							aria-live="polite"
						>
							<Loader2 className="size-8 animate-spin text-muted-foreground" />
						</div>
					) : null}

					{error ? (
						<p
							className="mx-auto mt-10 max-w-md rounded-3xl bg-background p-8 text-center text-muted-foreground text-sm"
							role="alert"
						>
							{error}
						</p>
					) : null}

					{!loading && !error ? (
						<>
							{/* Short centred lead, then Favorite + Notify — the full
							    biography lives on the person page. */}
							<section className="mx-auto mt-10 flex max-w-2xl flex-col items-center px-1 text-center">
								{lead ? (
									<p className="line-clamp-3 text-balance font-semibold text-2xl text-foreground leading-snug tracking-tight sm:text-[1.75rem]">
										{lead}
									</p>
								) : null}
								{/* Same Favorite + Notify row as the person page hero. */}
								<PersonDetailFavoriteActions personId={seed.personId} />
							</section>

							<section className="mt-14">
								<div className="mb-5 flex items-baseline justify-between gap-3 px-1">
									<h3 className="font-semibold text-foreground text-lg tracking-tight">
										Filmography
									</h3>
									{filmography.length ? (
										<p className="text-muted-foreground text-sm tabular-nums">
											{filmography.length}{" "}
											{filmography.length === 1 ? "title" : "titles"}
										</p>
									) : null}
								</div>
								<PersonFilmographyGrid rows={filmography} />
							</section>
						</>
					) : null}
				</div>
			</DetailDrawerScrollBody>
			<SheetScrollScrims
				showHeaderFade={showHeaderFade}
				showFooterFade={showFooterFade}
				footerTone="filmography"
			/>
		</div>
	);
}
