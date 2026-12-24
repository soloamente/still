import { iso1A2Code } from "@rapideditor/country-coder";
import { BoundedTtlCache } from "../bounded-ttl-cache";
import { cachedRead, cacheRedis } from "../redis-cache";
import { isMbid } from "./music-map";
import { musicBrainz } from "./music-sources";

/** A concert or festival still to come, from MusicBrainz. */
export type ArtistEvent = {
	id: string;
	name: string;
	/** Day it starts, `2027-07-07`. */
	date: string;
	/** Last day, when it runs for several. */
	endDate: string | null;
	/** Local time, `18:00`. */
	time: string | null;
	venue: string | null;
	city: string | null;
	/** Two letters, worked out from where the venue is. */
	countryCode: string | null;
	url: string;
};

type MbPlace = {
	id?: string;
	name?: string;
	coordinates?: { latitude?: number | string; longitude?: number | string };
	area?: { name?: string } | null;
};

export type MbEvent = {
	id?: string;
	name?: string;
	cancelled?: boolean;
	time?: string;
	"life-span"?: { begin?: string; end?: string };
	relations?: { place?: { id?: string; name?: string } }[];
};

const EVENTS_TTL_SEC = 12 * 60 * 60;
const EVENTS_MAX = 100;
const PLACES_PER_REQUEST = 40;
const FULL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const memory = new BoundedTtlCache<ArtistEvent[]>(30 * 60_000, 200);

const today = () => new Date().toISOString().slice(0, 10);

function countryOf(place: MbPlace | undefined): string | null {
	const { latitude, longitude } = place?.coordinates ?? {};
	if (latitude == null || longitude == null) return null;
	const point: [number, number] = [Number(longitude), Number(latitude)];
	return point.every(Number.isFinite) ? iso1A2Code(point) : null;
}

export function toArtistEvents(
	events: readonly MbEvent[],
	places: ReadonlyMap<string, MbPlace>,
): ArtistEvent[] {
	return events
		.flatMap((event): ArtistEvent[] => {
			const date = event["life-span"]?.begin ?? "";
			if (!isMbid(event.id) || !FULL_DATE.test(date) || event.cancelled) {
				return [];
			}
			const held = event.relations?.find(({ place }) => place)?.place;
			const place = held?.id ? places.get(held.id) : undefined;
			const end = event["life-span"]?.end;
			return [
				{
					id: event.id,
					name: event.name ?? "Concert",
					date,
					endDate: end && end !== date ? end : null,
					time: event.time?.slice(0, 5) || null,
					venue: held?.name ?? null,
					city: place?.area?.name ?? null,
					countryCode: countryOf(place),
					url: `https://musicbrainz.org/event/${event.id}`,
				},
			];
		})
		.sort((a, b) => a.date.localeCompare(b.date));
}

async function readPlaces(
	ids: readonly string[],
): Promise<Map<string, MbPlace>> {
	const places = new Map<string, MbPlace>();
	for (let start = 0; start < ids.length; start += PLACES_PER_REQUEST) {
		const wanted = ids.slice(start, start + PLACES_PER_REQUEST);
		const answer = await musicBrainz<{ places?: MbPlace[] }>("place", {
			query: wanted.map((id) => `pid:${id}`).join(" OR "),
			limit: String(PLACES_PER_REQUEST),
		});
		for (const place of answer?.places ?? []) {
			if (place.id) places.set(place.id, place);
		}
	}
	return places;
}

async function readEvents(artistId: string): Promise<ArtistEvent[]> {
	const answer = await musicBrainz<{ events?: MbEvent[] }>("event", {
		query: `arid:${artistId} AND begin:[${today()} TO *]`,
		limit: String(EVENTS_MAX),
	});
	const events = answer?.events ?? [];
	const placeIds = new Set(
		events.flatMap(({ relations = [] }) =>
			relations.flatMap(({ place }) => (isMbid(place?.id) ? [place.id] : [])),
		),
	);
	return toArtistEvents(events, await readPlaces([...placeIds]));
}

/** Soonest first. */
export async function loadArtistEvents(
	artistId: string,
): Promise<{ events: ArtistEvent[] }> {
	let events = memory.get(artistId);
	if (!events) {
		events = await cachedRead(
			await cacheRedis(),
			`sense:music:artist-events:v1:${artistId}`,
			EVENTS_TTL_SEC,
			() => readEvents(artistId),
		);
		memory.set(artistId, events);
	}
	// A kept list can still hold yesterday's concert.
	const now = today();
	return {
		events: events.filter(({ date, endDate }) => (endDate ?? date) >= now),
	};
}
