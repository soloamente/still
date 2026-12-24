import {
	afterEach,
	beforeEach,
	describe,
	expect,
	mock,
	spyOn,
	test,
} from "bun:test";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { Elysia } from "elysia";

/** Routes that catch errors themselves must not send database text to clients. */

const databaseError = new DrizzleQueryError(
	'select "secret_column" from "secret_table" where "id" = $1',
	["secret-param"],
	new Error('relation "secret_table" does not exist'),
);

// Every staff route checks permission first, so failing there reaches its
// catch block without touching the database.
mock.module("@still/auth", () => ({
	auth: {
		api: {
			getSession: async () => ({
				session: { id: "session-1" },
				user: { id: "staff-1", role: "admin" },
			}),
			userHasPermission: async () => {
				throw databaseError;
			},
		},
		handler: () => new Response("ok"),
	},
}));

const watchStreakSync = await import("../lib/watch-streak-sync");
const quoteImport = await import("../lib/quote-import");
const quoteProvider = await import("../lib/quote-provider");
const { handleAppError, UNEXPECTED_ERROR_MESSAGE } = await import(
	"../server/app-on-error"
);
const { planFeaturesRoute } = await import("./plan-features");
const { quotesRoute } = await import("./quotes");
const { staffRoute } = await import("./staff");
const { staffFeedbackRoute } = await import("./staff-feedback");
const { streaksRoute } = await import("./streaks");

const app = new Elysia({ aot: false })
	.use(planFeaturesRoute)
	.use(quotesRoute)
	.use(staffRoute)
	.use(staffFeedbackRoute)
	.use(streaksRoute)
	.onError(handleAppError);

function call(method: string, path: string, body?: unknown) {
	return app.handle(
		new Request(`http://localhost${path}`, {
			method,
			...(body === undefined
				? {}
				: {
						headers: { "content-type": "application/json" },
						body: JSON.stringify(body),
					}),
		}),
	);
}

const LEAK = /secret|select|relation|failed query/i;
const planFeature = {
	name: "Feature",
	description: "Text",
	buildStatus: "exists",
	tierIds: [],
};

let consoleError: ReturnType<typeof spyOn<Console, "error">>;
beforeEach(() => {
	consoleError = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
	mock.restore();
});

function expectLogged() {
	expect(consoleError.mock.calls.flat()).toContain(databaseError);
}

describe("staff routes hide unexpected errors", () => {
	const cases: [string, string, unknown?][] = [
		["GET", "/api/staff/users"],
		["GET", "/api/staff/feedback"],
		["GET", "/api/staff/plan-features"],
		["POST", "/api/staff/plan-features", planFeature],
		["PATCH", "/api/staff/plan-features/feat-1", planFeature],
		["DELETE", "/api/staff/plan-features/feat-1"],
	];
	for (const [method, path, body] of cases) {
		test(`${method} ${path}`, async () => {
			const response = await call(method, path, body);
			const text = await response.text();

			expect(response.status).toBe(500);
			expect(text).not.toMatch(LEAK);
			expect(JSON.parse(text).error).toBe(UNEXPECTED_ERROR_MESSAGE);
			expectLogged();
		});
	}
});

test("GET /api/streaks/me hides a database error", async () => {
	spyOn(watchStreakSync, "getWatchStreakSnapshot").mockRejectedValue(
		databaseError,
	);

	const response = await call("GET", "/api/streaks/me");

	expect(response.status).toBe(503);
	expect(await response.text()).toBe("Couldn't load your streak. Try again.");
	expectLogged();
});

test("POST /api/quotes/import hides a database error", async () => {
	spyOn(quoteProvider, "isQuoteImportEnabled").mockReturnValue(true);
	spyOn(quoteProvider, "resolveQuoteProvider").mockReturnValue(
		{} as ReturnType<typeof quoteProvider.resolveQuoteProvider>,
	);
	spyOn(quoteImport, "importMovieQuotesNow").mockRejectedValue(databaseError);

	const response = await call("POST", "/api/quotes/import", { movieId: 550 });

	expect(response.status).toBe(502);
	expect(await response.text()).toBe("Couldn't import the quotes. Try again.");
	expectLogged();
});
