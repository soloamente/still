import type { GameMedia, GameMediaTrailer } from "./game-steam-media";

export const IGDB_MEDIA_FIELDS =
	"videos.name,videos.video_id,screenshots.image_id";

export type IgdbMediaPayload = {
	videos?: readonly {
		id?: number;
		name?: string | null;
		video_id?: string | null;
	}[];
	screenshots?: readonly { image_id?: string | null }[];
};

const YOUTUBE_ID = /^[\w-]{6,20}$/;
const IGDB_IMAGE_ID = /^[a-z0-9]+$/i;

/** Games not on Steam: YouTube trailers + IGDB screenshots, no clips. */
export function mapIgdbMedia(payload: IgdbMediaPayload): GameMedia {
	const trailers: GameMediaTrailer[] = [];
	for (const video of payload.videos ?? []) {
		const videoId = video.video_id?.trim();
		if (video.id == null || !videoId || !YOUTUBE_ID.test(videoId)) continue;
		trailers.push({
			id: `igdb-${video.id}`,
			name: video.name?.trim() || "Trailer",
			thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
			highlight: trailers.length === 0,
			source: { kind: "youtube", videoId },
		});
	}
	const screens = (payload.screenshots ?? [])
		.map((shot) => shot.image_id?.trim())
		.filter((id): id is string => !!id && IGDB_IMAGE_ID.test(id))
		.map((id) => ({
			thumbUrl: `https://images.igdb.com/igdb/image/upload/t_screenshot_med/${id}.jpg`,
			fullUrl: `https://images.igdb.com/igdb/image/upload/t_1080p/${id}.jpg`,
		}));
	return { trailers, clips: [], screens };
}
