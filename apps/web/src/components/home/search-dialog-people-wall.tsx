"use client";

import { Skeleton } from "@still/ui/components/skeleton";
import { cn } from "@still/ui/lib/utils";

import {
	PersonRow,
	PersonTile,
	TopPersonCard,
} from "@/components/home/search-dialog-person-card";
import type { CastCrewSearchHit } from "@/lib/cast-crew-search-query";

/** Sized by the dialog, not the window: five across wherever names still fit. */
const WALL_CLASS = "grid grid-cols-3 gap-2.5 @min-[34rem]:grid-cols-5";
/** The lead card takes four cells of the wall. */
const LEAD_CELL_CLASS = "col-span-2 row-span-2";

/** Fills the wall exactly: 4 lead cells and 11 tiles, in rows of 3 or 5. */
const WALL_SKELETON_SLOTS = "abcdefghijk".split("");

type PeopleWallProps = {
	people: CastCrewSearchHit[];
	label: string;
	focusedIndex: number | null;
	indexBase?: number;
	/** Gives the best match a large card. */
	hasLead?: boolean;
	onSelect: (person: CastCrewSearchHit) => void;
};

/** Most searched people, before anything is typed. */
export function PeopleBrowseWall({
	people,
	label,
	focusedIndex,
	indexBase = 0,
	onSelect,
}: PeopleWallProps) {
	return (
		<div className="@container">
			<ul aria-label={label} className={WALL_CLASS}>
				{people.map((person, index) => (
					<li
						key={person.id}
						className={cn("min-w-0", index === 0 && LEAD_CELL_CLASS)}
					>
						<PersonTile
							person={person}
							isLead={index === 0}
							resultIndex={indexBase + index}
							isFocused={focusedIndex === indexBase + index}
							onSelect={() => onSelect(person)}
						/>
					</li>
				))}
			</ul>
		</div>
	);
}

/** Cast and crew for a typed name. Expects people with photos first. */
export function PeopleResultsWall({
	people,
	label,
	focusedIndex,
	indexBase = 0,
	hasLead = true,
	onSelect,
}: PeopleWallProps) {
	const cards = people.map((person, index) => ({
		person,
		resultIndex: indexBase + index,
		isFocused: focusedIndex === indexBase + index,
		onSelect: () => onSelect(person),
	}));
	const faces = cards.filter(({ person }) => person.profileUrl);
	const top = hasLead ? faces[0] : undefined;
	const tiles = top ? faces.slice(1) : faces;
	const rows = cards.filter(({ person }) => !person.profileUrl);
	return (
		<section aria-label={label} className="@container flex flex-col gap-2.5">
			{top ? <TopPersonCard key={top.person.id} {...top} /> : null}
			{tiles.length > 0 ? (
				<ul className={WALL_CLASS}>
					{tiles.map((card) => (
						<li key={card.person.id} className="min-w-0">
							<PersonTile {...card} />
						</li>
					))}
				</ul>
			) : null}
			{rows.length > 0 ? (
				<ul className="grid gap-2.5 sm:grid-cols-2">
					{rows.map((card) => (
						<li key={card.person.id} className="min-w-0">
							<PersonRow {...card} />
						</li>
					))}
				</ul>
			) : null}
		</section>
	);
}

export function PeopleWallSkeleton({ isBrowse }: { isBrowse: boolean }) {
	return (
		<div className="@container flex flex-col gap-2.5">
			{isBrowse ? (
				<span className="sr-only">Loading people</span>
			) : (
				<Skeleton className="@2xl:h-46 h-44 rounded-2xl" />
			)}
			<div aria-hidden className={WALL_CLASS}>
				{isBrowse ? (
					<Skeleton className={cn("h-full rounded-2xl", LEAD_CELL_CLASS)} />
				) : null}
				{WALL_SKELETON_SLOTS.slice(0, isBrowse ? undefined : 10).map((slot) => (
					<Skeleton
						key={slot}
						className="@2xl:aspect-5/6 aspect-3/4 rounded-2xl"
					/>
				))}
			</div>
		</div>
	);
}
