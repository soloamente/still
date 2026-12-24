"use client";

import { ArrowUpRightGlyph18 } from "@still/ui/icons/nucleo-ui/ArrowUpRightGlyph18";
import { EarthGlyph18 } from "@still/ui/icons/nucleo-ui/EarthGlyph18";
import { useState } from "react";

import { LoadFailure } from "@/components/music/load-failure";
import { SectionTitle } from "@/components/music/music-detail-sections";
import { CountryFlagIcon } from "@/components/ui/country-flag-icon";
import { StillPopoverSelect } from "@/components/ui/still-popover-select";
import { heroCountryName } from "@/lib/listing-detail-hero-facts";
import {
	ALL_COUNTRIES,
	eventCountries,
	eventDay,
	startCountry,
} from "@/lib/music/artist-events";
import { useMusicResource } from "@/lib/music/music-client";
import type { ArtistEvent } from "@/lib/music/music-types";

const FIRST_ROWS = 6;
const SKELETONS = [0, 1, 2];
const TEXT_BUTTON_CLASS =
	"inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-background px-4 font-medium text-foreground text-sm outline-none focus-visible:ring-2 focus-visible:ring-foreground";

function EventRow({ event }: { event: ArtistEvent }) {
	const start = eventDay(event.date);
	const country = heroCountryName(event.countryCode);
	const place = [event.city, country].filter(Boolean).join(", ");
	const until = event.endDate ? eventDay(event.endDate) : null;
	return (
		<li>
			<a
				href={event.url}
				target="_blank"
				rel="noreferrer"
				className="group/event flex items-center gap-4 rounded-2xl p-2.5 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-foreground [@media(hover:hover)]:hover:bg-background/60"
			>
				<time
					dateTime={event.date}
					className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-background tabular-nums"
				>
					<span className="text-muted-foreground text-xs">{start.month}</span>
					<span className="font-semibold text-foreground text-lg leading-tight">
						{start.day}
					</span>
				</time>
				<span className="min-w-0 flex-1">
					<span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
						{event.countryCode ? (
							<CountryFlagIcon
								countryCode={event.countryCode}
								size={18}
								className="size-[18px] shrink-0"
							/>
						) : null}
						<span className="truncate">{place || event.name}</span>
					</span>
					<span className="block truncate text-muted-foreground text-sm">
						{[event.venue, place ? event.name : null]
							.filter(Boolean)
							.join(" · ")}
					</span>
				</span>
				<span className="shrink-0 text-right text-muted-foreground text-sm tabular-nums max-sm:hidden">
					{[
						start.year,
						until ? `until ${until.month} ${until.day}` : event.time,
					]
						.filter(Boolean)
						.join(" · ")}
				</span>
				<span className="sr-only">Opens on MusicBrainz</span>
				<ArrowUpRightGlyph18
					aria-hidden
					className="size-4 shrink-0 text-muted-foreground"
				/>
			</a>
		</li>
	);
}

/** Dates to come, in the person's country or everywhere. */
export function ArtistEvents({
	artistId,
	artistName,
	region,
}: {
	artistId: string;
	artistName: string;
	/** The viewer's country, when it is known. */
	region: string | null;
}) {
	const { data, status, reload } = useMusicResource<{ events: ArtistEvent[] }>(
		`artists/${artistId}/events`,
	);
	const [picked, setPicked] = useState<string | null>(null);
	const [isLong, setIsLong] = useState(false);
	const events = data?.events ?? [];
	const country = picked ?? startCountry(events, region);
	const shown =
		country === ALL_COUNTRIES
			? events
			: events.filter((event) => event.countryCode === country);
	const regionName = heroCountryName(region);
	const isElsewhere =
		picked === null && region !== null && country === ALL_COUNTRIES;
	const options = [
		{
			value: ALL_COUNTRIES,
			label: "All countries",
			icon: <EarthGlyph18 aria-hidden className="size-[18px] shrink-0" />,
		},
		...eventCountries(events, region).map((code) => ({
			value: code,
			label: heroCountryName(code) ?? code,
			icon: (
				<CountryFlagIcon
					countryCode={code}
					size={18}
					className="size-[18px] shrink-0"
				/>
			),
		})),
	];

	return (
		<section aria-label="Concerts" aria-busy={status === "loading"}>
			<div className="mb-3 flex min-h-11 items-center justify-between gap-4 px-4">
				<SectionTitle className="mb-0">Concerts</SectionTitle>
				{events.length > 0 ? (
					<StillPopoverSelect
						id="artist-events-country"
						value={country}
						onChange={(next) => {
							setPicked(next);
							setIsLong(false);
						}}
						options={options}
						placeholder="Country"
						listAriaLabel="Country"
						popoverSide="bottom"
						popoverAlign="end"
						wrapperClassName="min-h-0 w-auto"
						triggerClassName="h-11 w-auto gap-2 rounded-full bg-background px-4 font-medium text-sm"
						contentClassName="w-auto min-w-52"
					/>
				) : null}
			</div>
			{status === "error" ? (
				<LoadFailure what="concerts" onRetry={reload} />
			) : !data ? (
				<div aria-hidden className="flex flex-col gap-2 px-2.5">
					{SKELETONS.map((slot) => (
						<div
							key={slot}
							className="h-[4.75rem] animate-pulse rounded-2xl bg-background/50 motion-reduce:animate-none"
						/>
					))}
				</div>
			) : (
				<div className="px-1.5">
					{events.length > 0 && isElsewhere ? (
						<p className="px-2.5 pb-2 text-muted-foreground text-sm">
							No dates in {regionName} yet, so this shows every country.
						</p>
					) : null}
					{shown.length > 0 ? (
						<ul>
							{(isLong ? shown : shown.slice(0, FIRST_ROWS)).map((event) => (
								<EventRow key={event.id} event={event} />
							))}
						</ul>
					) : (
						<p className="px-2.5 py-4 text-muted-foreground text-sm">
							{country === ALL_COUNTRIES
								? "No dates announced yet"
								: `No dates in ${heroCountryName(country)} yet`}
						</p>
					)}
					<div className="flex flex-wrap items-center gap-2 px-2.5 pt-3">
						{!isLong && shown.length > FIRST_ROWS ? (
							<button
								type="button"
								onClick={() => setIsLong(true)}
								className={TEXT_BUTTON_CLASS}
							>
								Show all {shown.length} dates
							</button>
						) : null}
						<a
							href={`https://www.songkick.com/search?query=${encodeURIComponent(artistName)}`}
							target="_blank"
							rel="noreferrer"
							className={TEXT_BUTTON_CLASS}
						>
							Look on Songkick
							<ArrowUpRightGlyph18 aria-hidden className="size-4" />
						</a>
					</div>
					<p className="px-2.5 pt-3 text-muted-foreground text-xs">
						Dates come from MusicBrainz and some may be missing.
					</p>
				</div>
			)}
		</section>
	);
}
