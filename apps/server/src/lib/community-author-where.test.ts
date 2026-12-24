import { describe, expect, test } from "bun:test";
import { PgDialect } from "drizzle-orm/pg-core";

import { communityAuthorWhere } from "./leaderboard-profile-eligibility";

function toQuery(viewerId: string | null) {
	const where = communityAuthorWhere(viewerId);
	if (!where) throw new Error("Expected an author filter");
	return new PgDialect().sqlToQuery(where);
}

describe("communityAuthorWhere", () => {
	test("leaves out private and banned authors for guests", () => {
		const { sql, params } = toQuery(null);

		expect(sql).toContain('"is_private" = $1');
		expect(sql).toContain('"banned" = $2');
		expect(sql).not.toContain(" or ");
		expect(params).toEqual([false, false]);
	});

	test("lets the owner of a private profile see their own", () => {
		const { sql, params } = toQuery("viewer-1");

		expect(sql).toContain(" or ");
		expect(params).toEqual([false, "viewer-1", false]);
	});
});
