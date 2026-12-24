import { type Database, runWithRequestDb } from "@still/db";

/** Any chain of query calls (`from`, `where`, `limit`...) that resolves to no rows. */
function emptySelect(): unknown {
	const builder: unknown = new Proxy(
		{},
		{
			get(_target, method) {
				if (method !== "then") return () => builder;
				return (resolve: (rows: unknown[]) => unknown) =>
					Promise.resolve([]).then(resolve);
			},
		},
	);
	return builder;
}

/** Runs `fn` against a database with no rows. Writes are missing, so they throw. */
export function runWithEmptyDb<T>(fn: () => T): T {
	const emptyDb = { select: emptySelect } as unknown as Database;
	return runWithRequestDb(emptyDb, fn);
}
