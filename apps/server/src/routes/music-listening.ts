import { Elysia, t } from "elysia";
import { context } from "../context";
import {
	matchPlayingAlbum,
	readNowListening,
} from "../lib/music/music-connections";
import { readMusicLog } from "../lib/music/music-logs";
import { matchPlayingSong } from "../lib/music/music-playing-song";
import { readProfileListening } from "../lib/music/profile-listening";
import { hit } from "../lib/rate-limit";

/** Polled while a page is open, so it uses the cached session. */
export const musicListeningRoute = new Elysia({
	prefix: "/api/music/listening",
	tags: ["music"],
})
	.use(context)
	.get("/me", async ({ user, status }) => {
		if (!user) return status(401, "Sign in");
		return { now: await readNowListening(user.id, { onlyShared: false }) };
	})
	.get(
		"/album",
		async ({ query, user, status }) => {
			if (!user) return status(401, "Sign in");
			const isAllowed = hit(`music:playing:${user.id}`, {
				limit: 30,
				windowMs: 60_000,
			}).ok;
			if (!isAllowed) return status(429, "Slow down");
			try {
				return {
					album: await matchPlayingAlbum({
						title: query.title,
						artistName: query.artist,
					}),
				};
			} catch (error) {
				console.warn("[music] playing album match failed", error);
				return status(503, "Couldn't reach the music catalogue");
			}
		},
		{
			query: t.Object({
				title: t.String({ minLength: 1, maxLength: 300 }),
				artist: t.String({ minLength: 1, maxLength: 300 }),
			}),
		},
	)
	.get(
		"/song",
		async ({ query, user, status }) => {
			if (!user) return status(401, "Sign in");
			const isAllowed = hit(`music:playing-song:${user.id}`, {
				limit: 30,
				windowMs: 60_000,
			}).ok;
			if (!isAllowed) return status(429, "Slow down");
			try {
				const song = await matchPlayingSong({
					title: query.title,
					artistName: query.artist,
					albumTitle: query.album ?? null,
				});
				const log = song
					? await readMusicLog(user.id, { songId: song.id })
					: null;
				return { song, log };
			} catch (error) {
				console.warn("[music] playing song match failed", error);
				return status(503, "Couldn't reach the music catalogue");
			}
		},
		{
			query: t.Object({
				title: t.String({ minLength: 1, maxLength: 300 }),
				artist: t.String({ minLength: 1, maxLength: 300 }),
				album: t.Optional(t.String({ maxLength: 300 })),
			}),
		},
	)
	.get("/of/:handle", async ({ params, user, status }) => {
		const result = await readProfileListening(params.handle, user?.id ?? null);
		if (!result.ok) return status(result.status, result.error);
		return { now: result.now };
	});
