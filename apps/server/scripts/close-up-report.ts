/** Reads the Upstash project in apps/server/.env. Never writes. */
import { closeUpPuzzles, puzzleDate } from "../src/lib/close-up/puzzles";
import { summariseDay } from "../src/lib/close-up/report";
import {
	createRoundStore,
	type RoundRedis,
} from "../src/lib/close-up/round-store";
import { getRealtimeRedis } from "../src/lib/realtime-redis";

const redis = getRealtimeRedis();
if (!redis) {
	console.error("Upstash is not set in apps/server/.env, so there is no data.");
	process.exit(1);
}
const store = createRoundStore(redis as unknown as RoundRedis);
for (const puzzle of closeUpPuzzles()) {
	const date = puzzleDate(puzzle);
	const players = await store.players(date);
	const rows = await Promise.all(
		players.map(async (player) => ({
			player,
			round: await store.load(date, player),
		})),
	);
	console.log(`Day ${puzzle.number} (${date})`, summariseDay(rows));
}
process.exit(0);
