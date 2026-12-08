import { enabledSignInProviders } from "@still/auth";
import { Elysia } from "elysia";

/**
 * Which social sign-in buttons /sign-in and /sign-up should show. Public and
 * secret-free: just the provider ids whose keys are configured, in display order.
 */
export const authProvidersRoute = new Elysia({ prefix: "/api" }).get(
	"/auth-providers",
	({ set }) => {
		set.headers["cache-control"] = "public, max-age=300";
		return { providers: enabledSignInProviders() };
	},
);
