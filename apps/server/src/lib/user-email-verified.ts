import { db, user } from "@still/db";
import { eq } from "drizzle-orm";

/** Straight from the database: the session copy can be minutes old. */
export async function isUserEmailVerified(userId: string): Promise<boolean> {
	const [row] = await db
		.select({ emailVerified: user.emailVerified })
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);
	return row?.emailVerified === true;
}
