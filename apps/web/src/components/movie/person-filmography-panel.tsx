"use client";

import { Loader2 } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { DetailDrawerScrollBody } from "@/components/movie/detail-drawer-scroll-body";
import { PersonCreditPortrait } from "@/components/movie/person-credit-portrait";
import { PersonFilmographyGrid } from "@/components/movie/person-filmography-grid";
import { SheetScrollScrims } from "@/components/movie/sheet-scroll-scrims";
import {
	type PersonFilmographyPayload,
	type PersonFilmographySeed,
	splitPersonBiography,
} from "@/lib/person-filmography";
import { fetchPersonFilmography } from "@/lib/still-api-fetch";
import { isTmdbCdnUrl } from "@/lib/tmdb-poster-url";
import { useCastCrewMonochromeOnHover } from "@/lib/use-cast-crew-monochrome-pref";
import { useSheetScrollFades } from "@/lib/use-sheet-scroll-fades";

/** Body text shown before "Read more". */
const BIO_PREVIEW_CHARS = 420;
/** Photos in the strip under the biography. */
const PHOTOS_MAX = 10;

function formatPersonDate(iso: string | null | undefined): string | null {
	if (!iso) return null;
	const date = new Date(`${iso}T00:00:00Z`);
	if (Number.isNaN(date.getTime())) return null;
	return new Intl.DateTimeFormat(undefined, {
		year: "numeric",
		month: "long",
		day: "numeric",
		timeZone: "UTC",
	}).format(date);
}

function personFacts(
	person: NonNullable<PersonFilmographyPayload["person"]>,
	titleCount: number,
): string[] {
	const facts: string[] = [];
	const born = formatPersonDate(person.birthday);
	if (born) {
		facts.push(
			person.placeOfBirth
				? `Born ${born} · ${person.placeOfBirth}`
				: `Born ${born}`,
		);
	}
	const died = formatPersonDate(person.deathday);
	if (died) facts.push(`Died ${died}`);
	if (titleCount > 0) {
		facts.push(
			`${titleCount} ${titleCount === 1 ? "title" : "titles"} in film & TV`,
		);
	}
	return facts;
}

/**
 * One person's sheet — laid out like a Mobbin Awards entry: a centred
 * portrait, the biography's first line as a bold lead, quiet body text and
 * facts, a strip of photos, then the full film + TV catalogue.
 * Used by the global filmography sheet and the nested cast & crew sheet.
 */
export function PersonFilmographyPanel({
	seed,
	active,
	nested = false,
}: {
	seed: PersonFilmographySeed;
	active: boolean;
	nested?: boolean;
}) {
	const scrollRef = useRef<HTMLDivElement>(null);

	const contentKey = `${seed.personId}:${seed.roleHint ?? ""}`;
	const { showHeaderFade, showFooterFade } = useSheetScrollFades(
		scrollRef,
		active,
		contentKey,
	);

	const [payload, setPayload] = useState<PersonFilmographyPayload | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [bioExpanded, setBioExpanded] = useState(false);

	useEffect(() => {
		if (!active) return;

		let cancelled = false;
		setLoading(true);
		setError(null);
		setPayload(null);
		setBioExpanded(false);

		void fetchPersonFilmography(seed.personId)
			.then((res) => {
				if (cancelled) return;
				const data = res.data as PersonFilmographyPayload | null;
				if (!data || res.error) {
					setError("Could not load filmography.");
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
				if (!cancelled) setError("Could not load filmography.");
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
	const { lead, body } = splitPersonBiography(person?.biography);
	const bodyIsLong = (body?.length ?? 0) > BIO_PREVIEW_CHARS;
	const bodyShown =
		body && bodyIsLong && !bioExpanded
			? `${body.slice(0, BIO_PREVIEW_CHARS).replace(/\s+\S*$/, "")}…`
			: body;
	const facts = person ? personFacts(person, filmography.length) : [];
	const photos = (payload?.screenshots ?? []).slice(0, PHOTOS_MAX);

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
						<h2 className="mt-2 text-balance font-semibold text-3xl text-foreground tracking-tight sm:text-4xl">
							{displayName}
						</h2>
						{seed.roleHint ? (
							<p className="mt-2 text-balance text-muted-foreground text-sm">
								{seed.roleHint}
							</p>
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
							{/* Editorial copy — bold lead, quiet body (Mobbin Awards entry). */}
							{lead || facts.length ? (
								<section className="mx-auto mt-12 max-w-2xl px-1">
									{lead ? (
										<p className="text-pretty font-semibold text-2xl text-foreground leading-snug tracking-tight sm:text-[1.75rem]">
											{lead}
										</p>
									) : null}
									{bodyShown ? (
										<p className="mt-6 whitespace-pre-line text-pretty text-base text-foreground/75 leading-relaxed">
											{bodyShown}
										</p>
									) : null}
									{bodyIsLong ? (
										<button
											type="button"
											onClick={() => setBioExpanded((prev) => !prev)}
											className="mt-3 rounded-full font-medium text-foreground text-sm underline decoration-from-font underline-offset-4 [@media(hover:hover)]:hover:opacity-80"
										>
											{bioExpanded ? "Show less" : "Read more"}
										</button>
									) : null}
									{facts.length ? (
										<ul className="mt-8 flex flex-wrap gap-2">
											{facts.map((fact) => (
												<li
													key={fact}
													className="rounded-full bg-background px-4 py-2 text-foreground/85 text-sm"
												>
													{fact}
												</li>
											))}
										</ul>
									) : null}
								</section>
							) : null}

							{photos.length > 1 ? (
								<section
									className="mt-12"
									aria-label={`Photos of ${displayName}`}
								>
									<div className="flex snap-x gap-3 overflow-x-auto overscroll-x-contain px-1 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
										{photos.map((photo) => {
											const ratio =
												photo.aspectRatio && photo.aspectRatio > 0
													? photo.aspectRatio
													: 2 / 3;
											return (
												<div
													key={photo.key}
													className="relative h-52 shrink-0 snap-start overflow-hidden rounded-3xl bg-background sm:h-64"
													style={{ aspectRatio: String(ratio) }}
												>
													<Image
														src={photo.src}
														alt={photo.label ?? ""}
														fill
														sizes="(max-width: 640px) 70vw, 28rem"
														className="object-cover"
														unoptimized={isTmdbCdnUrl(photo.src)}
													/>
												</div>
											);
										})}
									</div>
								</section>
							) : null}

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
