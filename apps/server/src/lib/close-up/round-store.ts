import { EMPTY_ROUND, type Round } from "./round";

const KEEP_SEC = 30 * 24 * 60 * 60;
/** Longer than a slow catalogue lookup, short enough to clear after a crash. */
const LOCK_SEC = 30;

/** The slice of Upstash this needs. */
export type RoundRedis = {
	get: <T>(key: string) => Promise<T | null>;
	set: (
		key: string,
		value: unknown,
		opts: { ex: number; nx?: true },
	) => Promise<unknown>;
	del: (key: string) => Promise<unknown>;
	sadd: (key: string, member: string) => Promise<unknown>;
	smembers: (key: string) => Promise<string[]>;
	expire: (key: string, seconds: number) => Promise<unknown>;
};

export function createRoundStore(redis: RoundRedis) {
	const roundKey = (date: string, player: string) =>
		`sense:close-up:round:${date}:${player}`;
	const playersKey = (date: string) => `sense:close-up:players:${date}`;

	return {
		async load(date: string, player: string): Promise<Round> {
			return (await redis.get<Round>(roundKey(date, player))) ?? EMPTY_ROUND;
		},

		async save(date: string, player: string, round: Round): Promise<void> {
			await redis.set(roundKey(date, player), round, { ex: KEEP_SEC });
			await redis.sadd(playersKey(date), player);
			await redis.expire(playersKey(date), KEEP_SEC);
		},

		async players(date: string): Promise<string[]> {
			return redis.smembers(playersKey(date));
		},

		/** Runs `work`, or returns null when this player's last guess is still being handled. */
		async exclusively<T>(
			date: string,
			player: string,
			work: () => Promise<T>,
		): Promise<T | null> {
			const key = `${roundKey(date, player)}:lock`;
			const locked = await redis.set(key, "1", { ex: LOCK_SEC, nx: true });
			if (!locked) return null;
			try {
				return await work();
			} finally {
				await redis.del(key);
			}
		},
	};
}

export type RoundStore = ReturnType<typeof createRoundStore>;

/** For tests, and for local development without Upstash. Lost on restart. */
export function createMemoryRedis(): RoundRedis {
	const values = new Map<string, unknown>();
	const sets = new Map<string, Set<string>>();
	return {
		get: async <T>(key: string) => (values.get(key) as T | undefined) ?? null,
		set: async (key, value, opts) => {
			if (opts.nx && values.has(key)) return null;
			values.set(key, value);
			return "OK";
		},
		del: async (key) => values.delete(key),
		sadd: async (key, member) => {
			sets.set(key, new Set([...(sets.get(key) ?? []), member]));
		},
		smembers: async (key) => [...(sets.get(key) ?? [])],
		expire: async () => 1,
	};
}

let devStore: RoundStore | null = null;

/** Null in production without Upstash: the game is then unavailable, never silently lossy. */
export async function closeUpRoundStore(): Promise<RoundStore | null> {
	const { getRealtimeRedis } = await import("../realtime-redis");
	const redis = getRealtimeRedis();
	if (redis) return createRoundStore(redis as unknown as RoundRedis);
	if (process.env.NODE_ENV === "production") return null;
	devStore ??= createRoundStore(createMemoryRedis());
	return devStore;
}
