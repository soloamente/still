#!/usr/bin/env bun
/**
 * Pre-commit Biome runner. Reads staged paths from git so Windows never splits
 * `HBO Max/presence.ts` into separate argv tokens for Biome.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
);

const BIOME_GLOB = /\.(js|ts|cjs|mjs|d\.cts|d\.mts|jsx|tsx|json|jsonc)$/i;

/** Skip paths Biome should never touch (matches biome.json excludes). */
function shouldSkip(relativePath) {
	const normalized = relativePath.replace(/\\/g, "/");
	if (normalized.includes("/vendor/premid-activities/")) return true;
	if (normalized.startsWith("apps/sense-companion/vendor/")) return true;
	if (normalized.startsWith(".claude/")) return true;
	if (normalized.startsWith(".agents/")) return true;
	if (normalized.startsWith(".worktrees/")) return true;
	if (normalized.includes("/.next/")) return true;
	if (normalized.includes("/.output/")) return true;
	return false;
}

const listed = spawnSync(
	"git",
	["diff", "--cached", "--name-only", "--diff-filter=ACM", "-z"],
	{ cwd: repoRoot, encoding: "utf8" },
);

if (listed.status !== 0) {
	process.exit(listed.status ?? 1);
}

const files = listed.stdout
	.split("\0")
	.filter(Boolean)
	.filter((relative) => BIOME_GLOB.test(relative))
	.filter((relative) => !shouldSkip(relative))
	.map((relative) => path.join(repoRoot, relative))
	.filter((absolute) => existsSync(absolute));

if (files.length === 0) {
	process.exit(0);
}

/** Windows caps a command line near 32,000 characters, so large commits run in batches. */
const BATCH_SIZE = 150;

let exitCode = 0;
for (let start = 0; start < files.length; start += BATCH_SIZE) {
	const result = spawnSync(
		process.execPath,
		[
			"biome",
			"check",
			"--write",
			"--no-errors-on-unmatched",
			"--files-ignore-unknown=true",
			...files.slice(start, start + BATCH_SIZE),
		],
		{
			cwd: repoRoot,
			stdio: "inherit",
			shell: false,
		},
	);
	if (result.error) console.error(result.error.message);
	if (result.status !== 0) exitCode = result.status ?? 1;
}

process.exit(exitCode);
