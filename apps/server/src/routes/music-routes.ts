import { Elysia } from "elysia";
import { musicRoute } from "./music";
import { musicConnectionsRoute } from "./music-connections";
import { musicListeningRoute } from "./music-listening";

/** Mounted as one, because the app's route chain is near TypeScript's depth limit. */
export const musicRoutes = new Elysia({ name: "music-routes" })
	.use(musicListeningRoute)
	.use(musicRoute)
	.use(musicConnectionsRoute);
