/**
 * Map Elysia error codes to HTTP status for consistent client handling.
 * Without this, NOT_FOUND responses default to 200 and browsers treat them as success.
 */
export function mapElysiaErrorStatus(code: string | number): number {
	switch (code) {
		case "NOT_FOUND":
			return 404;
		case "VALIDATION":
			return 422;
		case "PARSE":
			return 400;
		case "INVALID_COOKIE_SIGNATURE":
			return 401;
		case "INTERNAL_SERVER_ERROR":
			return 500;
		default:
			return 500;
	}
}

/** What clients see when something breaks that they can't fix themselves. */
export const UNEXPECTED_ERROR_MESSAGE = "Something went wrong. Try again.";

type AppErrorContext = {
	error: unknown;
	code: string | number;
	body?: unknown;
	request: Request;
	set: { status?: number | string };
};

/**
 * With `aot: false` Elysia lets a malformed JSON body through as a bare
 * `SyntaxError` instead of its own `PARSE` error. The body was read but never
 * reached `ctx.body`; a `JSON.parse` failing later, in our own code, has one.
 */
function isMalformedBody({ error, body, request }: AppErrorContext): boolean {
	return error instanceof SyntaxError && request.bodyUsed && body === undefined;
}

/**
 * Global `onError`. Only expected errors (validation, parse, not found) explain
 * themselves to the client. Anything mapped to 500 can carry SQL or upstream
 * details in its message, so that text goes to the log and nowhere else.
 */
export function handleAppError(ctx: AppErrorContext): {
	error: string;
	code: string | number;
} {
	const { error, set } = ctx;
	const code = isMalformedBody(ctx) ? "PARSE" : ctx.code;
	console.error(`[server] error code=${code}`, error);
	// Map Elysia codes to HTTP status so clients do not treat NOT_FOUND as 200 OK.
	const status = mapElysiaErrorStatus(code);
	set.status = status;
	if (status >= 500) return { error: UNEXPECTED_ERROR_MESSAGE, code };
	return {
		error: error instanceof Error ? error.message : String(error),
		code,
	};
}
