import { expect, test } from "bun:test";
import { db } from "@still/db";
import { sql } from "drizzle-orm";

import { getRealtimeRedis } from "../lib/realtime-redis";

test("tests cannot reach the live database", async () => {
	// Checked first, so a missing guard fails here before any query is sent.
	expect(new URL(process.env.DATABASE_URL ?? "").host).toBe("127.0.0.1:1");

	const query = async () => await db.execute(sql`select 1`);
	await expect(query()).rejects.toThrow();
});

test("tests cannot reach the live Redis", () => {
	expect(getRealtimeRedis()).toBeNull();
});
