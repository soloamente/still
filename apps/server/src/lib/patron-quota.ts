import { hit } from "./rate-limit";
import { getRealtimeRedis } from "./realtime-redis";

export type QuotaWindow = { name: string; limit: number; windowMs: number };

export type QuotaCounter = {
	incr: (key: string) => Promise<number>;
	expire: (key: string, seconds: number) => Promise<unknown>;
};

async function spendWindow(
	redis: QuotaCounter | null,
	key: string,
	window: QuotaWindow,
	now: number,
): Promise<boolean> {
	if (redis) {
		try {
			const bucket = Math.floor(now / window.windowMs);
			const redisKey = `sense:quota:${key}:${window.name}:${bucket}`;
			const count = await redis.incr(redisKey);
			if (count === 1) {
				await redis.expire(redisKey, Math.ceil(window.windowMs / 1000) + 5);
			}
			return count <= window.limit;
		} catch (error) {
			console.error("[patron-quota] redis failed", error);
		}
	}
	return hit(`${key}:${window.name}`, window).ok;
}

/**
 * Counts one action against every window; false once any is used up. Counters
 * live in Redis so they hold across servers. Without it (local dev, an outage)
 * each process counts for itself.
 */
export async function spendQuota(
	key: string,
	windows: readonly QuotaWindow[],
	options: { redis?: QuotaCounter | null; now?: number } = {},
): Promise<boolean> {
	const redis =
		options.redis === undefined ? getRealtimeRedis() : options.redis;
	const now = options.now ?? Date.now();
	for (const window of windows) {
		if (!(await spendWindow(redis, key, window, now))) return false;
	}
	return true;
}
