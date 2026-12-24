import { enabledSignInProviders } from "@still/auth";
import type { SignInProviderId } from "@still/auth/lib/social-providers";
import { db } from "@still/db";
import { account, passkey, session } from "@still/db/schema/auth";
import { patronSteamConnection } from "@still/db/schema/game";
import { and, count, eq, gt, ne } from "drizzle-orm";
import { Elysia } from "elysia";

import { freshContext } from "../context";
import { disconnectSteamForUser } from "../lib/game-steam-sync-db";
import { hit } from "../lib/rate-limit";
import { type DeviceKind, describeDevice } from "../lib/session-device";
import {
	type SignInMethodsSummary,
	summarizeSignInMethods,
} from "../lib/sign-in-methods-summary";

type SessionRow = {
	id: string;
	userAgent: string | null;
	geoCity: string | null;
	geoCountry: string | null;
	createdAt: Date;
	updatedAt: Date;
};

/** Data access for the Security tab â€” injectable so route tests skip Neon. */
export type MeSecurityStore = {
	listSessions: (userId: string) => Promise<SessionRow[]>;
	listAccounts: (
		userId: string,
	) => Promise<{ providerId: string; createdAt: Date }[]>;
	steamLinkedAt: (userId: string) => Promise<Date | null>;
	passkeyCount: (userId: string) => Promise<number>;
	/** Deletes the session only when it belongs to `userId`; false when none matched. */
	deleteSession: (userId: string, sessionId: string) => Promise<boolean>;
	/** Deletes every session of `userId` except `keepSessionId`; returns how many. */
	deleteOtherSessions: (
		userId: string,
		keepSessionId: string,
	) => Promise<number>;
	deleteSteamLink: (userId: string) => Promise<boolean>;
};

export type SecurityDevice = {
	id: string;
	current: boolean;
	kind: DeviceKind;
	label: string;
	city: string | null;
	country: string | null;
	lastActiveAt: string;
	createdAt: string;
};

export type MeSecurityResponse = {
	devices: SecurityDevice[];
	methods: SignInMethodsSummary;
};

export const neonMeSecurityStore: MeSecurityStore = {
	listSessions: (userId) =>
		db
			.select({
				id: session.id,
				userAgent: session.userAgent,
				geoCity: session.geoCity,
				geoCountry: session.geoCountry,
				createdAt: session.createdAt,
				updatedAt: session.updatedAt,
			})
			.from(session)
			.where(
				and(eq(session.userId, userId), gt(session.expiresAt, new Date())),
			),
	listAccounts: (userId) =>
		db
			.select({ providerId: account.providerId, createdAt: account.createdAt })
			.from(account)
			.where(eq(account.userId, userId)),
	steamLinkedAt: async (userId) => {
		const [row] = await db
			.select({ connectedAt: patronSteamConnection.connectedAt })
			.from(patronSteamConnection)
			.where(eq(patronSteamConnection.userId, userId))
			.limit(1);
		return row?.connectedAt ?? null;
	},
	passkeyCount: async (userId) => {
		const [row] = await db
			.select({ n: count() })
			.from(passkey)
			.where(eq(passkey.userId, userId));
		return row?.n ?? 0;
	},
	deleteSession: async (userId, sessionId) => {
		const rows = await db
			.delete(session)
			.where(and(eq(session.id, sessionId), eq(session.userId, userId)))
			.returning({ id: session.id });
		return rows.length > 0;
	},
	deleteOtherSessions: async (userId, keepSessionId) => {
		const rows = await db
			.delete(session)
			.where(and(eq(session.userId, userId), ne(session.id, keepSessionId)))
			.returning({ id: session.id });
		return rows.length;
	},
	deleteSteamLink: (userId) => disconnectSteamForUser(userId),
};

type AuthState = {
	user: { id: string } | null;
	session: { id: string } | null;
};

type RateLimitHit = (
	key: string,
	opts: { limit: number; windowMs: number },
) => { ok: boolean; remaining: number; resetAt: number };

const ACTION_RATE_LIMIT = { limit: 10, windowMs: 60_000 };
const RATE_LIMIT_MESSAGE = "Too many requests. Try again in a minute.";

interface MeSecurityRouteOptions {
	/** Test seam — production uses the shared in-process limiter. */
	rateLimitHit?: RateLimitHit;
	deriveAuth?: () => AuthState;
	store?: MeSecurityStore;
	configuredProviders?: () => SignInProviderId[];
}

function toDevice(row: SessionRow, currentId: string): SecurityDevice {
	const { kind, label } = describeDevice(row.userAgent);
	return {
		id: row.id,
		current: row.id === currentId,
		kind,
		label,
		city: row.geoCity,
		country: row.geoCountry,
		lastActiveAt: row.updatedAt.toISOString(),
		createdAt: row.createdAt.toISOString(),
	};
}

/** Current device first, then most recently active. */
function compareDevices(a: SecurityDevice, b: SecurityDevice): number {
	if (a.current !== b.current) return a.current ? -1 : 1;
	return b.lastActiveAt.localeCompare(a.lastActiveAt);
}

async function loadMethods(
	store: MeSecurityStore,
	userId: string,
	configured: SignInProviderId[],
): Promise<SignInMethodsSummary> {
	const [accounts, steamLinkedAt, passkeyCount] = await Promise.all([
		store.listAccounts(userId),
		store.steamLinkedAt(userId),
		store.passkeyCount(userId),
	]);
	return summarizeSignInMethods({
		configured,
		accounts,
		steamLinkedAt,
		passkeyCount,
	});
}

/** Settings â†’ Security: devices, sign-in methods, device sign-out, Steam disconnect. */
export function buildMeSecurityRoute(
	options: MeSecurityRouteOptions = {},
): Elysia {
	const store = options.store ?? neonMeSecurityStore;
	const configuredProviders =
		options.configuredProviders ?? enabledSignInProviders;
	const checkLimit = options.rateLimitHit ?? hit;
	const limited = (userId: string) =>
		!checkLimit(`me-security:${userId}`, ACTION_RATE_LIMIT).ok;
	const base = new Elysia({ prefix: "/api/me/security", tags: ["me"] });
	const deriveAuth = options.deriveAuth;
	const withAuth = (deriveAuth
		? base.derive({ as: "global" }, () => deriveAuth())
		: base.use(freshContext)) as unknown as Elysia;

	return withAuth
		.get("", async (ctx) => {
			const { user, session: current, status } = ctx as typeof ctx & AuthState;
			if (!user || !current) return status(401, "Sign in");
			const [rows, methods] = await Promise.all([
				store.listSessions(user.id),
				loadMethods(store, user.id, configuredProviders()),
			]);
			const devices = rows
				.map((row) => toDevice(row, current.id))
				.sort(compareDevices);
			return { devices, methods } satisfies MeSecurityResponse;
		})
		.delete("/devices/:id", async (ctx) => {
			const {
				user,
				session: current,
				params,
				status,
			} = ctx as typeof ctx & AuthState & { params: { id: string } };
			if (!user || !current) return status(401, "Sign in");
			if (limited(user.id)) return status(429, RATE_LIMIT_MESSAGE);
			if (params.id === current.id) {
				return status(
					400,
					"To sign out of this device, use Sign out in the account menu",
				);
			}
			const deleted = await store.deleteSession(user.id, params.id);
			if (!deleted) return status(404, "Device not found");
			return { ok: true as const };
		})
		.delete("/devices", async (ctx) => {
			const { user, session: current, status } = ctx as typeof ctx & AuthState;
			if (!user || !current) return status(401, "Sign in");
			if (limited(user.id)) return status(429, RATE_LIMIT_MESSAGE);
			const signedOut = await store.deleteOtherSessions(user.id, current.id);
			return { ok: true as const, signedOut };
		})
		.delete("/steam", async (ctx) => {
			const { user, session: current, status } = ctx as typeof ctx & AuthState;
			if (!user || !current) return status(401, "Sign in");
			if (limited(user.id)) return status(429, RATE_LIMIT_MESSAGE);
			// Accepted race: this last-method check and the delete below aren't atomic
			// on Neon http (no transactions). It only matters if the patron removes
			// another sign-in method at the very same moment.
			const methods = await loadMethods(store, user.id, configuredProviders());
			const steam = methods.providers.find((p) => p.id === "steam");
			if (!steam?.linkedAt) return status(404, "Steam isn't connected");
			if (!steam.canRemove) {
				return status(
					409,
					"Steam is your only way to sign in. Add a password or passkey first.",
				);
			}
			await store.deleteSteamLink(user.id);
			return { ok: true as const };
		}) as unknown as Elysia;
}

export const meSecurityRoute = buildMeSecurityRoute();
