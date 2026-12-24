import { db, planFeature, planFeatureTier, planTier } from "@still/db";
import { eq } from "drizzle-orm";

import { PLAN_FEATURES, PLAN_TIERS } from "./plan-catalogue";

/** Fills an empty database. Existing rows change through `plans:update`. */
export async function seedPlanCatalogue() {
	console.log("Seeding plan tiers…");
	await db
		.insert(planTier)
		.values([...PLAN_TIERS])
		.onConflictDoNothing();

	console.log("Seeding plan features…");
	for (const [i, f] of PLAN_FEATURES.entries()) {
		// Stable slug id for new installs; existing rows keep legacy ids after key backfill.
		const id = f.key;
		await db
			.insert(planFeature)
			.values({
				id,
				key: f.key,
				name: f.name,
				description: f.description,
				buildStatus: f.buildStatus,
				sortOrder: i,
			})
			.onConflictDoNothing({ target: planFeature.key });
		const [existing] = await db
			.select({ id: planFeature.id })
			.from(planFeature)
			.where(eq(planFeature.key, f.key))
			.limit(1);
		const featureId = existing?.id ?? id;
		if (f.tiers.length === 0) continue;
		await db
			.insert(planFeatureTier)
			.values(f.tiers.map((tierId) => ({ featureId, tierId })))
			.onConflictDoNothing();
	}
	console.log("Done.");
}
