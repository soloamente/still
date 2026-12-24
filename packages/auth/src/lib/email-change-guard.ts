import {
	APIError,
	createAuthMiddleware,
	getSessionFromCtx,
} from "better-auth/api";

import { isBlockedEmailChange, isEmailChangePath } from "./sign-in-methods";

/** `hooks.before`: see `isBlockedEmailChange`. Reads the session fresh. */
export const emailChangeGuard = createAuthMiddleware(async (ctx) => {
	if (!isEmailChangePath(ctx.path)) return;
	const session = await getSessionFromCtx(ctx, { disableCookieCache: true });
	if (isBlockedEmailChange(ctx.path, session?.user.emailVerified === true)) {
		throw new APIError("FORBIDDEN", {
			message: "This email is already confirmed",
		});
	}
});
