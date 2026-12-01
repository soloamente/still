import { redirect } from "next/navigation";
import { connection } from "next/server";

import {
	currentWrappedYear,
	yearInReviewPagePath,
} from "@/lib/year-in-review-share";

/** Wrapped lobby — always opens the current UTC calendar year. */
export default async function YearInReviewLobbyPage() {
	// Current year is request-time (Cache Components refuses `new Date()` in a prerender).
	await connection();
	redirect(yearInReviewPagePath(currentWrappedYear()));
}
