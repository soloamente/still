import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
	db,
	planFeature,
	planFeatureTier,
	planTier,
	roadmapItem,
} from "@still/db";
import { and, eq, inArray } from "drizzle-orm";

import {
	PLAN_FEATURES,
	PLAN_TIERS,
	plannedRoadmapItems,
} from "../src/lib/plan-catalogue";

/**
 * Brings the plan tables and the public roadmap in line with
 * `src/lib/plan-catalogue.ts`.
 *
 * Nothing is deleted except a feature's place on a plan. Prices are only
 * reported, because Polar charges its own. Roadmap entries that already exist
 * are left alone, so staff edits stay.
 *
 * Usage:
 *   bun run scripts/update-plan-catalogue.ts            # show the difference
 *   bun run scripts/update-plan-catalogue.ts --apply    # back up, then write
 */
const APPLY = process.argv.includes("--apply");
const BACKUP_DIR = join(import.meta.dir, "../../../tmp/plan-catalogue");

async function main(): Promise<void> {
	const [tiers, features, featureTiers, roadmap] = await Promise.all([
		db.select().from(planTier),
		db.select().from(planFeature),
		db.select().from(planFeatureTier),
		db.select().from(roadmapItem),
	]);

	if (APPLY) {
		await mkdir(BACKUP_DIR, { recursive: true });
		const stamp = new Date().toISOString().replace(/[:.]/g, "-");
		const file = join(BACKUP_DIR, `${stamp}.json`);
		await writeFile(
			file,
			JSON.stringify({ tiers, features, featureTiers, roadmap }, null, "\t"),
		);
		console.log(`[plans] backup saved: ${file}`);
	}

	for (const next of PLAN_TIERS) {
		const row = tiers.find((tier) => tier.id === next.id);
		if (!row) {
			console.log(`[plans] missing plan ${next.id}: run the seed first`);
			continue;
		}
		if (
			row.priceMonthly !== next.priceMonthly ||
			row.priceYearly !== next.priceYearly
		) {
			console.log(`[plans] ${next.id}: price differs, not changed`);
		}
		if (row.tagline === next.tagline) continue;
		console.log(
			`[plans] ${next.id} tagline: "${row.tagline}" → "${next.tagline}"`,
		);
		if (APPLY) {
			await db
				.update(planTier)
				.set({ tagline: next.tagline })
				.where(eq(planTier.id, next.id));
		}
	}

	for (const [sortOrder, next] of PLAN_FEATURES.entries()) {
		const row = features.find((feature) => feature.key === next.key);
		const values = {
			name: next.name,
			description: next.description,
			buildStatus: next.buildStatus,
			sortOrder,
		};
		const featureId = row?.id ?? next.key;
		const isSame =
			row &&
			row.name === values.name &&
			row.description === values.description &&
			row.buildStatus === values.buildStatus &&
			row.sortOrder === values.sortOrder;

		if (!isSame) {
			const status =
				row && row.buildStatus !== next.buildStatus
					? ` ${row.buildStatus} → ${next.buildStatus}`
					: "";
			console.log(
				`[plans] ${row ? "change" : "add"} ${next.key}: "${row?.name ?? ""}" → "${next.name}"${status}`,
			);
			if (APPLY && row) {
				await db
					.update(planFeature)
					.set({ ...values, updatedAt: new Date() })
					.where(eq(planFeature.id, featureId));
			} else if (APPLY) {
				await db
					.insert(planFeature)
					.values({ id: featureId, key: next.key, ...values });
			}
		}

		const current = featureTiers
			.filter((link) => link.featureId === featureId)
			.map((link) => link.tierId);
		const added = next.tiers.filter((tier) => !current.includes(tier));
		const removed = current.filter(
			(tier) => !(next.tiers as readonly string[]).includes(tier),
		);
		if (added.length > 0) {
			console.log(`[plans]   ${next.key}: + ${added.join(", ")}`);
			if (APPLY) {
				await db
					.insert(planFeatureTier)
					.values(added.map((tierId) => ({ featureId, tierId })))
					.onConflictDoNothing();
			}
		}
		if (removed.length > 0) {
			console.log(`[plans]   ${next.key}: - ${removed.join(", ")}`);
			if (APPLY) {
				await db
					.delete(planFeatureTier)
					.where(
						and(
							eq(planFeatureTier.featureId, featureId),
							inArray(planFeatureTier.tierId, removed),
						),
					);
			}
		}
	}

	const known = new Set(PLAN_FEATURES.map((feature) => feature.key));
	for (const row of features) {
		if (!known.has(row.key)) {
			console.log(`[plans] not in the catalogue, left alone: ${row.key}`);
		}
	}

	const missing = plannedRoadmapItems().filter(
		(item) => !roadmap.some((row) => row.id === item.id),
	);
	for (const item of missing) {
		console.log(`[roadmap] add ${item.id} (${item.status}): "${item.title}"`);
	}
	if (APPLY && missing.length > 0) {
		await db
			.insert(roadmapItem)
			.values(missing.map((item) => ({ ...item, isPublished: true })))
			.onConflictDoNothing();
	}

	console.log(
		APPLY ? "[plans] done" : "[plans] nothing written, add --apply to write",
	);
}

main()
	.then(() => process.exit(0))
	.catch((error) => {
		console.error("[plans] failed", error);
		process.exit(1);
	});
