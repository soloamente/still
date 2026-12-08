# Settings → Security Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new Settings → Security tab where patrons link and unlink sign-in accounts (logo grid), set a password, manage passkeys, and see and sign out signed-in devices (drawn device cards with city and country).

**Architecture:** Server: a new `me-security` Elysia route returns devices and sign-in methods in one payload and owns device sign-out and Steam disconnect. Sessions get `geo_city` / `geo_country`, filled by a Better Auth `session.create.before` hook from hosting geo headers. Pure helpers (device label, geo headers, last-method rule) are unit-tested. Web: a Security settings page made of three sections, using UI SDK (`@ui-sdk/react`) for Menu, Alert Dialog, Tooltip and pending Buttons, and `motion/react` for animation.

**Tech Stack:** Bun + Elysia, Better Auth 1.6.9, Drizzle + Neon Postgres, Next.js 16 / React 19, Tailwind v4, UI SDK (beta), bowser (MIT), motion/react, bun:test.

**Spec:** `docs/superpowers/specs/2026-12-09-security-settings-design.md`

**Spec adjustments made while planning (keep these):**
- Device sign-out goes through our own endpoints by session **id** (`DELETE /api/me/security/devices/:id`, `DELETE /api/me/security/devices`), so session tokens never reach the browser. The spec's `token` field becomes `id`.
- Steam disconnect lives at `DELETE /api/me/security/steam` (not under `/api/games`), next to the other Security actions.
- The server computes `canRemove` for each linked method, so the web never re-implements the last-method rule.
- Steam connect gets a `return=security` query that is carried in the OpenID callback URL (it must match on both legs) and only ever picks one of two fixed Settings paths.

---

## Ground rules for every task

- **Repo:** `C:\Users\adgv\Documents\Projects\still`. Run commands from the repo root unless a step says otherwise. Shell is Git Bash.
- **The working tree holds the user's own unfinished work** in many files (for example `apps/server/src/routes/games.ts`, `apps/web/src/components/profile/settings-section-panels.tsx`, `packages/db/src/migrations/meta/_journal.json`, `bun.lock`). **Never `git add` a whole shared file.** Stage only your hunks (`git add -p`, or write the index blob from `HEAD` + your change with `git hash-object -w` + `git update-index --cacheinfo`). New files can be added whole. After each commit run `git show --stat HEAD` and check nothing unrelated slipped in.
- **Type checks:**
  - auth: `./node_modules/.bin/tsc -p packages/auth/tsconfig.json --noEmit` (clean today)
  - web: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep -c "error TS"` (24 today, none in files this plan touches; must stay 24)
  - server: `./node_modules/.bin/tsc -p apps/server/tsconfig.json --noEmit` has older errors; only check your files with `| grep -E "<your file names>"`
- **Lint:** `./node_modules/.bin/biome check --write <only the files you touched>`.
- **Tests:** `bun test <path>` from the package directory that owns the file.
- **Restart the API after adding files under `packages/*`:** bun `--hot` doesn't pick up new files there. Use the preview tools: `preview_stop` on `still-server`, then `preview_start` with name `still-server`. Never kill processes by PID (other sessions share the machine).
- **Commits:** conventional style; end every message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. A lefthook pre-commit runs biome.
- **UI SDK:** headless beta. Import each part from its own entry (`@ui-sdk/react/menu`, `/alert-dialog`, `/tooltip`, `/button`); there is no root import. Popups render in place in the top layer (no portal). A natively disabled trigger can't show a tooltip: use `aria-disabled="true"` and ignore presses. Style with Tailwind on `className` and the state attributes `data-open`, `data-pending`, `data-starting-style`, `data-ending-style`, `data-disabled`. APIs can differ by beta version: before using a part, check its props in `node_modules/@ui-sdk/react` type files.
- **Sense UI rules (from AGENTS.md):** depth comes from surface tokens (`bg-card` panels, `bg-background` insets) — **no borders, rings or shadows**; Settings buttons are `type="button"` (Settings wraps the page in one `<form>`); motion from `motion/react`, respecting `useReducedMotion()`; Nucleo icons where they exist; modal overlays sit at `z-[250]`.

---

## File map

| File | Status | Responsibility |
|---|---|---|
| `packages/auth/src/lib/session-geo.ts` (+ `.test.ts`) | new | `sessionGeoFromHeaders(headers)` |
| `packages/auth/src/index.ts` | modify | session `additionalFields`, merged `databaseHooks` with geo fill |
| `packages/db/src/schema/auth.ts` | modify | `geoCity`, `geoCountry` on `session` |
| `packages/db/src/migrations/0058_session_geo.sql` + journal entry | new / modify | add the two columns |
| `apps/server/src/lib/session-device.ts` (+ `.test.ts`) | new | `describeDevice(userAgent)` via bowser |
| `apps/server/src/lib/sign-in-methods-summary.ts` (+ `.test.ts`) | new | `summarizeSignInMethods(...)` incl. `canRemove` |
| `apps/server/src/routes/me-security.ts` (+ `.test.ts`) | new | GET + DELETE endpoints |
| `apps/server/src/server/app.ts` | modify | register `meSecurityRoute` |
| `apps/server/src/lib/game-steam-openid.ts` (+ test) | modify | `return` target on the Steam callback URL |
| `apps/server/src/routes/games.ts` | modify (Steam hunks only) | pass `return` through connect + callback |
| `apps/web/package.json`, `bun.lock` | modify | `@ui-sdk/react`, `@ui-sdk/core` |
| `packages/ui/src/styles/globals.css` | modify | UI SDK cascade layer import |
| `apps/web/src/lib/me-security-api.ts` | new | typed fetch helpers |
| `apps/web/src/lib/me-account-nav.ts` | modify | Security nav item |
| `apps/web/src/components/profile/me-account-nav.tsx` | modify | Security icon |
| `apps/web/src/app/(app)/me/settings/security/page.tsx` | new | route |
| `apps/web/src/components/profile/settings-security-section.tsx` | new | page composition and data loading |
| `apps/web/src/components/profile/security/device-art.tsx` | new | SVG device drawings |
| `apps/web/src/components/profile/security/device-card.tsx` | new | one device card + sign-out; shared pill/dialog classes |
| `apps/web/src/components/profile/security/devices-panel.tsx` | new | grid, sign out all others, exit animation |
| `apps/web/src/components/profile/security/sign-in-method-tile.tsx` | new | one provider tile + menu / connect |
| `apps/web/src/components/profile/security/sign-in-methods-panel.tsx` | new | grid + password row + disconnect dialog |
| `apps/web/src/lib/relative-time.ts` (+ test) | new only if no equivalent exists (Task 9 checks) | "2 hours ago" |
| `apps/web/src/components/profile/settings-section-panels.tsx` | modify | remove Passkeys from Profile |
| `apps/web/src/lib/legal-policy-bodies.ts` | modify | one privacy sentence |

---

### Task 1: Session geo helper

**Files:**
- Create: `packages/auth/src/lib/session-geo.ts`
- Test: `packages/auth/src/lib/session-geo.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";
import { sessionGeoFromHeaders } from "./session-geo";

const h = (entries: Record<string, string>) => new Headers(entries);

describe("sessionGeoFromHeaders", () => {
	test("reads Cloudflare city and country", () => {
		expect(
			sessionGeoFromHeaders(h({ "cf-ipcity": "Milan", "cf-ipcountry": "IT" })),
		).toEqual({ city: "Milan", country: "IT" });
	});

	test("decodes Vercel's URL-encoded city", () => {
		expect(
			sessionGeoFromHeaders(
				h({ "x-vercel-ip-city": "S%C3%A3o%20Paulo", "x-vercel-ip-country": "BR" }),
			),
		).toEqual({ city: "São Paulo", country: "BR" });
	});

	test("prefers Cloudflare when both are present", () => {
		expect(
			sessionGeoFromHeaders(h({ "cf-ipcountry": "IT", "x-vercel-ip-country": "FR" })),
		).toEqual({ city: null, country: "IT" });
	});

	test("drops unknown country codes and empty values", () => {
		expect(sessionGeoFromHeaders(h({ "cf-ipcountry": "XX" }))).toBeNull();
		expect(sessionGeoFromHeaders(h({ "cf-ipcountry": "T1" }))).toBeNull();
		expect(sessionGeoFromHeaders(h({ "cf-ipcity": "  " }))).toBeNull();
	});

	test("returns null with no headers", () => {
		expect(sessionGeoFromHeaders(undefined)).toBeNull();
		expect(sessionGeoFromHeaders(h({}))).toBeNull();
	});

	test("keeps malformed percent-encoding as-is instead of throwing", () => {
		expect(sessionGeoFromHeaders(h({ "x-vercel-ip-city": "Bad%E0" }))?.city).toBe(
			"Bad%E0",
		);
	});
});
```

- [ ] **Step 2: Run it to see it fail**

Run (from `packages/auth`): `bun test src/lib/session-geo.test.ts`
Expected: FAIL — `Cannot find module './session-geo'`.

- [ ] **Step 3: Implement**

```ts
/**
 * Rough sign-in location for Settings → Security device cards, read from the
 * geo headers our hosts already send (Cloudflare first, then Vercel). No
 * third-party lookup. `null` when nothing usable is present (localhost).
 */
export type SessionGeo = { city: string | null; country: string | null };

/** "Unknown" and Tor codes the hosts send when they can't place an IP. */
const UNKNOWN_COUNTRY_CODES = new Set(["XX", "T1"]);

const GEO_HEADER_SOURCES: readonly [city: string, country: string][] = [
	["cf-ipcity", "cf-ipcountry"],
	["x-vercel-ip-city", "x-vercel-ip-country"],
];

function decodeHeaderValue(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

function cleanCity(value: string | null): string | null {
	if (!value) return null;
	const decoded = decodeHeaderValue(value).trim();
	return decoded.length > 0 ? decoded : null;
}

function cleanCountry(value: string | null): string | null {
	const code = value?.trim().toUpperCase() ?? "";
	if (!/^[A-Z]{2}$/.test(code) || UNKNOWN_COUNTRY_CODES.has(code)) return null;
	return code;
}

export function sessionGeoFromHeaders(
	headers: Headers | undefined | null,
): SessionGeo | null {
	if (!headers) return null;
	for (const [cityHeader, countryHeader] of GEO_HEADER_SOURCES) {
		const city = cleanCity(headers.get(cityHeader));
		const country = cleanCountry(headers.get(countryHeader));
		if (city || country) return { city, country };
	}
	return null;
}
```

- [ ] **Step 4: Run it to see it pass**

Run (from `packages/auth`): `bun test src/lib/session-geo.test.ts`
Expected: 6 pass, 0 fail.

- [ ] **Step 5: Commit**

```bash
git add packages/auth/src/lib/session-geo.ts packages/auth/src/lib/session-geo.test.ts
git commit -m "feat(auth): read sign-in city and country from host geo headers"
```

---

### Task 2: Session geo columns and hook

**Files:**
- Modify: `packages/db/src/schema/auth.ts` (the `session` table, ~lines 28–48)
- Create: `packages/db/src/migrations/0058_session_geo.sql`
- Modify: `packages/db/src/migrations/meta/_journal.json` (append idx 58 only; the working copy also holds the user's 0054/0055 entries — stage only yours)
- Modify: `packages/auth/src/index.ts`

- [ ] **Step 1: Add the columns to the Drizzle schema** — in the `session` column object, after `impersonatedBy`:

```ts
		// Rough sign-in place for Settings → Security (host geo headers, migration 0058).
		geoCity: text("geo_city"),
		geoCountry: text("geo_country"),
```

- [ ] **Step 2: Write the migration** — `packages/db/src/migrations/0058_session_geo.sql`:

```sql
ALTER TABLE "session" ADD COLUMN IF NOT EXISTS "geo_city" text;--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN IF NOT EXISTS "geo_country" text;
```

Append to the `entries` array of `_journal.json`, after the idx 57 entry:

```json
		{
			"idx": 58,
			"version": "7",
			"when": 1779205400000,
			"tag": "0058_session_geo",
			"breakpoints": true
		}
```

- [ ] **Step 3: Declare the fields and add the hook in Better Auth** — in `packages/auth/src/index.ts`:

1. Next to the other `./lib/*` imports:

```ts
import { sessionGeoFromHeaders } from "./lib/session-geo";
```

2. After `buildDiscordDatabaseHooks`, add:

```ts
/** Session geo fill (always on) plus the Discord account hooks (when configured). */
function buildDatabaseHooks(): BetterAuthOptions["databaseHooks"] {
	return {
		...buildDiscordDatabaseHooks(),
		session: {
			create: {
				before: async (session, context) => {
					const geo = sessionGeoFromHeaders(context?.headers);
					if (!geo) return;
					return {
						data: { ...session, geoCity: geo.city, geoCountry: geo.country },
					};
				},
			},
		},
	};
}
```

3. In `createAuth()`, replace `const discordDatabaseHooks = buildDiscordDatabaseHooks();` with `const databaseHooks = buildDatabaseHooks();`, and replace `...(discordDatabaseHooks ? { databaseHooks: discordDatabaseHooks } : {}),` with `databaseHooks,`.

4. In the `session: { cookieCache: … }` block, add (keep the existing comment and `cookieCache`):

```ts
			additionalFields: {
				geoCity: { type: "string", required: false, input: false },
				geoCountry: { type: "string", required: false, input: false },
			},
```

- [ ] **Step 4: Type-check auth**

Run: `./node_modules/.bin/tsc -p packages/auth/tsconfig.json --noEmit`
Expected: no output. If `context?.headers` is typed differently, inspect the hook's context type with `grep -n "databaseHooks" -A40 node_modules/better-auth/dist/types/*.d.ts | grep -n "context" | head` and read headers from the field it exposes (`headers` or `request.headers`).

- [ ] **Step 5: Apply the migration to the dev database**

Run (from `packages/db`): `bun run ./src/migrate.ts`
Expected: ends with `Migrations finished successfully.` (a `pg-connection-string` SSL warning above it is normal).

- [ ] **Step 6: Restart the API** (see ground rules) and sign in once at `http://localhost:3001/sign-in`. On localhost the new columns stay `NULL` — correct.

- [ ] **Step 7: Commit** (stage only your hunks in the schema, journal and `index.ts`)

```bash
git add packages/db/src/migrations/0058_session_geo.sql
git add -p packages/db/src/schema/auth.ts packages/auth/src/index.ts packages/db/src/migrations/meta/_journal.json
git commit -m "feat(auth): store sign-in city and country on each session"
```

---

### Task 3: Device label helper

**Files:**
- Modify: `apps/server/package.json` (add `bowser`)
- Create: `apps/server/src/lib/session-device.ts`
- Test: `apps/server/src/lib/session-device.test.ts`

- [ ] **Step 1: Add bowser**

Run (from `apps/server`): `bun add bowser@^2.15.1`
Expected: `"bowser"` under `dependencies` in `apps/server/package.json`.

- [ ] **Step 2: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";
import { describeDevice } from "./session-device";

const UA = {
	chromeWindows:
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
	safariIphone:
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
	safariIpad:
		"Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
	chromeAndroid:
		"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
	firefoxLinux: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
	safariMac:
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
	senseIphone: "Sense/1.0 (iPhone; iOS 18.1) CFNetwork/1568 Darwin/24.1.0",
};

describe("describeDevice", () => {
	test("Chrome on Windows is a laptop", () => {
		expect(describeDevice(UA.chromeWindows)).toEqual({ kind: "laptop", label: "Chrome on Windows" });
	});
	test("Safari on iPhone is a phone", () => {
		expect(describeDevice(UA.safariIphone)).toEqual({ kind: "phone", label: "Safari on iPhone" });
	});
	test("Safari on iPad is a tablet", () => {
		expect(describeDevice(UA.safariIpad)).toEqual({ kind: "tablet", label: "Safari on iPad" });
	});
	test("Chrome on an Android phone", () => {
		expect(describeDevice(UA.chromeAndroid)).toEqual({ kind: "phone", label: "Chrome on Android" });
	});
	test("Linux is a desktop", () => {
		expect(describeDevice(UA.firefoxLinux)).toEqual({ kind: "desktop", label: "Firefox on Linux" });
	});
	test("macOS is a laptop", () => {
		expect(describeDevice(UA.safariMac)).toEqual({ kind: "laptop", label: "Safari on macOS" });
	});
	test("the Sense iOS app gets its own label", () => {
		expect(describeDevice(UA.senseIphone)).toEqual({ kind: "phone", label: "Sense app on iPhone" });
	});
	test("missing or junk user agents are unknown", () => {
		expect(describeDevice(null)).toEqual({ kind: "unknown", label: "Unknown device" });
		expect(describeDevice("curl/8.4.0")).toEqual({ kind: "unknown", label: "Unknown device" });
	});
});
```

- [ ] **Step 3: Run it to see it fail**

Run (from `apps/server`): `bun test src/lib/session-device.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 4: Implement**

```ts
import Bowser from "bowser";

export type DeviceKind = "laptop" | "desktop" | "phone" | "tablet" | "unknown";

export type DeviceDescription = { kind: DeviceKind; label: string };

const UNKNOWN_DEVICE: DeviceDescription = { kind: "unknown", label: "Unknown device" };

/** The Sense iOS app sends `Sense/<version> (iPhone|iPad; …)`. */
const SENSE_APP_PATTERN = /^Sense\/[\d.]+ \((iPhone|iPad)/;

/** Bowser OS names → the names patrons know. */
const OS_LABELS: Record<string, string> = {
	"Chrome OS": "ChromeOS",
};

function kindFor(platformType: string | undefined, osName: string): DeviceKind {
	if (platformType === "mobile") return "phone";
	if (platformType === "tablet") return "tablet";
	// A laptop and a desktop can't be told apart; the laptop drawing is the friendlier guess.
	if (osName === "Windows" || osName === "macOS") return "laptop";
	return "desktop";
}

/** Settings → Security card title and drawing, from a session's user agent. */
export function describeDevice(userAgent: string | null | undefined): DeviceDescription {
	const ua = userAgent?.trim();
	if (!ua) return UNKNOWN_DEVICE;

	const senseApp = SENSE_APP_PATTERN.exec(ua);
	if (senseApp) {
		const model = senseApp[1] as "iPhone" | "iPad";
		return { kind: model === "iPad" ? "tablet" : "phone", label: `Sense app on ${model}` };
	}

	const parsed = Bowser.parse(ua);
	const browser = parsed.browser.name;
	const osName = parsed.os.name;
	if (!browser || !osName) return UNKNOWN_DEVICE;

	const model = parsed.platform.model;
	// iOS reads better by model ("Safari on iPhone") than by OS name.
	const where =
		osName === "iOS" && (model === "iPhone" || model === "iPad")
			? model
			: (OS_LABELS[osName] ?? osName);
	return { kind: kindFor(parsed.platform.type, osName), label: `${browser} on ${where}` };
}
```

- [ ] **Step 5: Run it to see it pass**

Run (from `apps/server`): `bun test src/lib/session-device.test.ts`
Expected: 8 pass. If bowser reports a different string for a fixture (for example no `model` for iPad, so `where` becomes `iOS`), adjust the mapping in `describeDevice` — never the expected labels.

- [ ] **Step 6: Commit** (`bun.lock` is shared: stage only the bowser lines)

```bash
git add apps/server/src/lib/session-device.ts apps/server/src/lib/session-device.test.ts
git add -p apps/server/package.json bun.lock
git commit -m "feat(server): describe a session's device from its user agent"
```

---

### Task 4: Sign-in methods summary (last-method rule)

**Files:**
- Create: `apps/server/src/lib/sign-in-methods-summary.ts`
- Test: `apps/server/src/lib/sign-in-methods-summary.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";
import { summarizeSignInMethods } from "./sign-in-methods-summary";

const linkedAt = new Date("2026-12-04T10:00:00Z");

describe("summarizeSignInMethods", () => {
	test("a single linked provider can't be removed", () => {
		const out = summarizeSignInMethods({
			configured: ["google", "discord", "steam"],
			accounts: [{ providerId: "google", createdAt: linkedAt }],
			steamLinkedAt: null,
			passkeyCount: 0,
		});
		expect(out.hasPassword).toBe(false);
		expect(out.providers).toEqual([
			{ id: "google", linkedAt: linkedAt.toISOString(), canRemove: false },
			{ id: "discord", linkedAt: null, canRemove: false },
			{ id: "steam", linkedAt: null, canRemove: false },
		]);
	});

	test("a passkey makes the only provider removable", () => {
		const out = summarizeSignInMethods({
			configured: ["google"],
			accounts: [{ providerId: "google", createdAt: linkedAt }],
			steamLinkedAt: null,
			passkeyCount: 1,
		});
		expect(out.providers[0]?.canRemove).toBe(true);
	});

	test("a password counts as another way in", () => {
		const out = summarizeSignInMethods({
			configured: ["google"],
			accounts: [
				{ providerId: "credential", createdAt: linkedAt },
				{ providerId: "google", createdAt: linkedAt },
			],
			steamLinkedAt: null,
			passkeyCount: 0,
		});
		expect(out.hasPassword).toBe(true);
		expect(out.providers[0]?.canRemove).toBe(true);
	});

	test("Steam alone can't be removed; with Google both can", () => {
		const steamOnly = summarizeSignInMethods({
			configured: ["steam"],
			accounts: [],
			steamLinkedAt: linkedAt,
			passkeyCount: 0,
		});
		expect(steamOnly.providers).toEqual([
			{ id: "steam", linkedAt: linkedAt.toISOString(), canRemove: false },
		]);
		const both = summarizeSignInMethods({
			configured: ["google", "steam"],
			accounts: [{ providerId: "google", createdAt: linkedAt }],
			steamLinkedAt: linkedAt,
			passkeyCount: 0,
		});
		expect(both.providers.map((p) => p.canRemove)).toEqual([true, true]);
	});

	test("a linked provider whose keys were removed still shows, after configured ones", () => {
		const out = summarizeSignInMethods({
			configured: ["google"],
			accounts: [{ providerId: "twitch", createdAt: linkedAt }],
			steamLinkedAt: null,
			passkeyCount: 1,
		});
		expect(out.providers.map((p) => p.id)).toEqual(["google", "twitch"]);
	});

	test("ignores account rows for providers Sense doesn't offer", () => {
		const out = summarizeSignInMethods({
			configured: ["google"],
			accounts: [{ providerId: "myspace", createdAt: linkedAt }],
			steamLinkedAt: null,
			passkeyCount: 0,
		});
		expect(out.providers.map((p) => p.id)).toEqual(["google"]);
	});
});
```

- [ ] **Step 2: Run it to see it fail**

Run (from `apps/server`): `bun test src/lib/sign-in-methods-summary.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

```ts
import type { SignInProviderId } from "@still/auth/lib/social-providers";

/** Display order on the Security logo grid. */
const PROVIDER_ORDER: readonly SignInProviderId[] = [
	"google",
	"apple",
	"discord",
	"github",
	"twitch",
	"twitter",
	"steam",
];

export type SignInMethodTile = {
	id: SignInProviderId;
	/** ISO date when linked, `null` when not linked. */
	linkedAt: string | null;
	/** True only when linked and at least one other way in remains. */
	canRemove: boolean;
};

export type SignInMethodsSummary = {
	providers: SignInMethodTile[];
	hasPassword: boolean;
	passkeyCount: number;
};

export type SignInMethodsInput = {
	/** Providers with keys on this server (`enabledSignInProviders()`). */
	configured: readonly SignInProviderId[];
	/** Better Auth `account` rows for the patron (`credential` = password). */
	accounts: readonly { providerId: string; createdAt: Date }[];
	steamLinkedAt: Date | null;
	passkeyCount: number;
};

function isOfferedProvider(id: string): id is SignInProviderId {
	return (PROVIDER_ORDER as readonly string[]).includes(id);
}

export function summarizeSignInMethods(input: SignInMethodsInput): SignInMethodsSummary {
	const linked = new Map<SignInProviderId, Date>();
	for (const account of input.accounts) {
		if (isOfferedProvider(account.providerId)) linked.set(account.providerId, account.createdAt);
	}
	if (input.steamLinkedAt) linked.set("steam", input.steamLinkedAt);

	const hasPassword = input.accounts.some((a) => a.providerId === "credential");
	const waysIn = linked.size + (hasPassword ? 1 : 0) + input.passkeyCount;

	const isConfigured = (id: SignInProviderId) => input.configured.includes(id);
	const ordered = [
		...PROVIDER_ORDER.filter(isConfigured),
		...PROVIDER_ORDER.filter((id) => !isConfigured(id) && linked.has(id)),
	];

	return {
		hasPassword,
		passkeyCount: input.passkeyCount,
		providers: ordered.map((id) => {
			const at = linked.get(id) ?? null;
			return { id, linkedAt: at ? at.toISOString() : null, canRemove: at !== null && waysIn > 1 };
		}),
	};
}
```

- [ ] **Step 4: Run it to see it pass**

Run (from `apps/server`): `bun test src/lib/sign-in-methods-summary.test.ts`
Expected: 6 pass.

- [ ] **Step 5: Commit**

```bash
git add apps/server/src/lib/sign-in-methods-summary.ts apps/server/src/lib/sign-in-methods-summary.test.ts
git commit -m "feat(server): summarize sign-in methods with a last-method guard"
```

---

### Task 5: `me-security` route

**Files:**
- Create: `apps/server/src/routes/me-security.ts`
- Test: `apps/server/src/routes/me-security.test.ts`
- Modify: `apps/server/src/server/app.ts` (import + `.use(meSecurityRoute)` right after `.use(meDiscordRoute)`)

Endpoints (all on a fresh session via `freshContext`):

| Method + path | Does |
|---|---|
| `GET /api/me/security` | `{ devices, methods }` |
| `DELETE /api/me/security/devices/:id` | deletes one of the caller's **other** sessions → `{ ok: true }`; 400 for the current one; 404 if not theirs |
| `DELETE /api/me/security/devices` | deletes all the caller's other sessions → `{ ok: true, signedOut: n }` |
| `DELETE /api/me/security/steam` | deletes the caller's Steam link → `{ ok: true }`; 404 if not linked; 409 if Steam is their only way in |

The route takes an injectable `store` so tests don't touch Neon — same pattern as `buildMeDiscordRoute({ deriveUser })` in `apps/server/src/routes/me-discord.ts`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "bun:test";
import { buildMeSecurityRoute, type MeSecurityStore } from "./me-security";

const ME = { id: "usr_me" };
const CURRENT_SESSION = "ses_current";
const now = new Date("2026-12-09T12:00:00Z");

const IPHONE_UA =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const WINDOWS_UA =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function makeStore(overrides: Partial<MeSecurityStore> = {}): MeSecurityStore {
	return {
		listSessions: async () => [
			{
				id: "ses_other",
				userAgent: IPHONE_UA,
				geoCity: "Milan",
				geoCountry: "IT",
				createdAt: now,
				updatedAt: new Date("2026-12-09T13:00:00Z"),
			},
			{
				id: CURRENT_SESSION,
				userAgent: WINDOWS_UA,
				geoCity: null,
				geoCountry: null,
				createdAt: now,
				updatedAt: now,
			},
		],
		listAccounts: async () => [{ providerId: "google", createdAt: now }],
		steamLinkedAt: async () => null,
		passkeyCount: async () => 0,
		deleteSession: async () => true,
		deleteOtherSessions: async () => 1,
		deleteSteamLink: async () => true,
		...overrides,
	};
}

function makeApp(store: MeSecurityStore, signedIn = true) {
	return buildMeSecurityRoute({
		deriveAuth: () =>
			signedIn
				? { user: ME, session: { id: CURRENT_SESSION } }
				: { user: null, session: null },
		store,
		configuredProviders: () => ["google", "steam"],
	});
}

const req = (method: string, path: string) =>
	new Request(`http://localhost${path}`, { method });

describe("GET /api/me/security", () => {
	test("401 when signed out", async () => {
		const res = await makeApp(makeStore(), false).handle(req("GET", "/api/me/security"));
		expect(res.status).toBe(401);
	});

	test("lists devices (current first) and sign-in methods", async () => {
		const res = await makeApp(makeStore()).handle(req("GET", "/api/me/security"));
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.devices.map((d: { id: string }) => d.id)).toEqual([CURRENT_SESSION, "ses_other"]);
		expect(body.devices[0]).toMatchObject({
			current: true,
			kind: "laptop",
			label: "Chrome on Windows",
			city: null,
		});
		expect(body.devices[1]).toMatchObject({
			current: false,
			kind: "phone",
			label: "Safari on iPhone",
			city: "Milan",
			country: "IT",
			lastActiveAt: "2026-12-09T13:00:00.000Z",
		});
		expect(body.devices[0]).not.toHaveProperty("token");
		expect(body.methods.providers).toEqual([
			{ id: "google", linkedAt: now.toISOString(), canRemove: false },
			{ id: "steam", linkedAt: null, canRemove: false },
		]);
	});
});

describe("DELETE /api/me/security/devices/:id", () => {
	test("refuses to sign out the current device", async () => {
		const res = await makeApp(makeStore()).handle(
			req("DELETE", `/api/me/security/devices/${CURRENT_SESSION}`),
		);
		expect(res.status).toBe(400);
	});

	test("404 when the session isn't the caller's", async () => {
		const res = await makeApp(makeStore({ deleteSession: async () => false })).handle(
			req("DELETE", "/api/me/security/devices/ses_someone_else"),
		);
		expect(res.status).toBe(404);
	});

	test("signs out another device", async () => {
		let deleted: [string, string] | null = null;
		const store = makeStore({
			deleteSession: async (userId, id) => {
				deleted = [userId, id];
				return true;
			},
		});
		const res = await makeApp(store).handle(req("DELETE", "/api/me/security/devices/ses_other"));
		expect(res.status).toBe(200);
		expect(deleted).toEqual([ME.id, "ses_other"]);
	});
});

describe("DELETE /api/me/security/devices", () => {
	test("signs out every other device", async () => {
		let args: [string, string] | null = null;
		const store = makeStore({
			deleteOtherSessions: async (userId, keep) => {
				args = [userId, keep];
				return 2;
			},
		});
		const res = await makeApp(store).handle(req("DELETE", "/api/me/security/devices"));
		expect(await res.json()).toEqual({ ok: true, signedOut: 2 });
		expect(args).toEqual([ME.id, CURRENT_SESSION]);
	});
});

describe("DELETE /api/me/security/steam", () => {
	test("409 when Steam is the only way in", async () => {
		const store = makeStore({ listAccounts: async () => [], steamLinkedAt: async () => now });
		const res = await makeApp(store).handle(req("DELETE", "/api/me/security/steam"));
		expect(res.status).toBe(409);
	});

	test("404 when Steam isn't linked", async () => {
		const res = await makeApp(makeStore()).handle(req("DELETE", "/api/me/security/steam"));
		expect(res.status).toBe(404);
	});

	test("removes the link when another way in remains", async () => {
		let removedFor: string | null = null;
		const store = makeStore({
			steamLinkedAt: async () => now,
			deleteSteamLink: async (userId) => {
				removedFor = userId;
				return true;
			},
		});
		const res = await makeApp(store).handle(req("DELETE", "/api/me/security/steam"));
		expect(res.status).toBe(200);
		expect(removedFor).toBe(ME.id);
	});
});
```

- [ ] **Step 2: Run it to see it fail**

Run (from `apps/server`): `bun test src/routes/me-security.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement** — `apps/server/src/routes/me-security.ts`:

```ts
import { enabledSignInProviders } from "@still/auth";
import type { SignInProviderId } from "@still/auth/lib/social-providers";
import { db } from "@still/db";
import { account, passkey, session } from "@still/db/schema/auth";
import { patronSteamConnection } from "@still/db/schema/game";
import { and, count, eq, gt, ne } from "drizzle-orm";
import { Elysia } from "elysia";

import { freshContext } from "../context";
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

/** Data access for the Security tab — injectable so route tests skip Neon. */
export type MeSecurityStore = {
	listSessions: (userId: string) => Promise<SessionRow[]>;
	listAccounts: (userId: string) => Promise<{ providerId: string; createdAt: Date }[]>;
	steamLinkedAt: (userId: string) => Promise<Date | null>;
	passkeyCount: (userId: string) => Promise<number>;
	/** Deletes the session only when it belongs to `userId`; false when none matched. */
	deleteSession: (userId: string, sessionId: string) => Promise<boolean>;
	/** Deletes every session of `userId` except `keepSessionId`; returns how many. */
	deleteOtherSessions: (userId: string, keepSessionId: string) => Promise<number>;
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
			.where(and(eq(session.userId, userId), gt(session.expiresAt, new Date()))),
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
		const [row] = await db.select({ n: count() }).from(passkey).where(eq(passkey.userId, userId));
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
	deleteSteamLink: async (userId) => {
		const rows = await db
			.delete(patronSteamConnection)
			.where(eq(patronSteamConnection.userId, userId))
			.returning({ userId: patronSteamConnection.userId });
		return rows.length > 0;
	},
};

type AuthState = {
	user: { id: string } | null;
	session: { id: string } | null;
};

interface MeSecurityRouteOptions {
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
	return summarizeSignInMethods({ configured, accounts, steamLinkedAt, passkeyCount });
}

/** Settings → Security: devices, sign-in methods, device sign-out, Steam disconnect. */
export function buildMeSecurityRoute(options: MeSecurityRouteOptions = {}): Elysia {
	const store = options.store ?? neonMeSecurityStore;
	const configuredProviders = options.configuredProviders ?? enabledSignInProviders;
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
			const devices = rows.map((row) => toDevice(row, current.id)).sort(compareDevices);
			return { devices, methods } satisfies MeSecurityResponse;
		})
		.delete("/devices/:id", async (ctx) => {
			const { user, session: current, params, status } = ctx as typeof ctx &
				AuthState & { params: { id: string } };
			if (!user || !current) return status(401, "Sign in");
			if (params.id === current.id) {
				return status(400, "Use Log out to sign out of this device");
			}
			const deleted = await store.deleteSession(user.id, params.id);
			if (!deleted) return status(404, "Device not found");
			return { ok: true as const };
		})
		.delete("/devices", async (ctx) => {
			const { user, session: current, status } = ctx as typeof ctx & AuthState;
			if (!user || !current) return status(401, "Sign in");
			const signedOut = await store.deleteOtherSessions(user.id, current.id);
			return { ok: true as const, signedOut };
		})
		.delete("/steam", async (ctx) => {
			const { user, status } = ctx as typeof ctx & AuthState;
			if (!user) return status(401, "Sign in");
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
```

Checks while implementing:
- Column names: `grep -n "providerId\|userId\|connectedAt" packages/db/src/schema/auth.ts packages/db/src/schema/game.ts` — use the real Drizzle keys if any differ.
- If `.get("")` doesn't match `/api/me/security`, try `.get("/")` and re-run the test.

- [ ] **Step 4: Run it to see it pass**

Run (from `apps/server`): `bun test src/routes/me-security.test.ts`
Expected: 9 pass.

- [ ] **Step 5: Register the route** — in `apps/server/src/server/app.ts`, next to the `meDiscordRoute` import:

```ts
import { meSecurityRoute } from "../routes/me-security";
```

and after `.use(meDiscordRoute)`:

```ts
	.use(meSecurityRoute)
```

- [ ] **Step 6: Type-check touched server files**

Run: `./node_modules/.bin/tsc -p apps/server/tsconfig.json --noEmit 2>&1 | grep -E "me-security|session-device|sign-in-methods-summary|server/app.ts"`
Expected: no output.

- [ ] **Step 7: Smoke test** (restart the API first — see ground rules)

Run: `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3001/api/me/security`
Expected: `401` (no cookie). The signed-in check is in Task 13.

- [ ] **Step 8: Commit**

```bash
git add apps/server/src/routes/me-security.ts apps/server/src/routes/me-security.test.ts
git add -p apps/server/src/server/app.ts
git commit -m "feat(server): Security API for devices, sign-in methods and Steam disconnect"
```

---

### Task 6: Steam connect can return to Security

**Files:**
- Modify: `apps/server/src/lib/game-steam-openid.ts` (`buildSteamConnectCallbackUrl`, ~line 76)
- Modify: `apps/server/src/lib/game-steam-openid.test.ts`
- Modify: `apps/server/src/routes/games.ts` (`/steam/connect` and `/steam/connect/callback`, ~lines 1169–1252 — **user WIP file: stage only these hunks**)

- [ ] **Step 1: Write the failing test** — add to `game-steam-openid.test.ts`, merging the new names into its existing import from `./game-steam-openid`:

```ts
describe("Steam connect return target", () => {
	test("adds return=security to the callback URL only for Security", () => {
		expect(buildSteamConnectCallbackUrl("http://localhost:3001", "abc", "security")).toBe(
			"http://localhost:3001/api/games/steam/connect/callback?nonce=abc&return=security",
		);
		expect(buildSteamConnectCallbackUrl("http://localhost:3001", "abc")).toBe(
			"http://localhost:3001/api/games/steam/connect/callback?nonce=abc",
		);
	});

	test("parses only the known target", () => {
		expect(parseSteamConnectReturn("security")).toBe("security");
		expect(parseSteamConnectReturn("https://evil.example")).toBe("profile");
		expect(parseSteamConnectReturn(undefined)).toBe("profile");
	});

	test("maps the target to a fixed Settings path", () => {
		expect(steamConnectSettingsPath("security")).toBe("/me/settings/security?linked=steam");
		expect(steamConnectSettingsPath("profile")).toBe("/me/settings/profile");
	});
});
```

- [ ] **Step 2: Run it to see it fail**

Run (from `apps/server`): `bun test src/lib/game-steam-openid.test.ts`
Expected: FAIL — `parseSteamConnectReturn` is not exported.

- [ ] **Step 3: Implement** — in `game-steam-openid.ts`, replace `buildSteamConnectCallbackUrl` with:

```ts
/** Where the Steam connect round trip lands: only these two, never a free URL. */
export type SteamConnectReturn = "profile" | "security";

export function parseSteamConnectReturn(value: unknown): SteamConnectReturn {
	return value === "security" ? "security" : "profile";
}

export function steamConnectSettingsPath(target: SteamConnectReturn): string {
	return target === "security" ? "/me/settings/security?linked=steam" : "/me/settings/profile";
}

export function buildSteamConnectCallbackUrl(
	origin: string,
	nonce: string,
	target: SteamConnectReturn = "profile",
): string {
	const url = new URL(`${origin}/api/games/steam/connect/callback`);
	url.searchParams.set("nonce", nonce);
	// Part of the OpenID return_to, so Steam's signature covers it too.
	if (target === "security") url.searchParams.set("return", "security");
	return url.toString();
}
```

- [ ] **Step 4: Run it to see it pass**

Run (from `apps/server`): `bun test src/lib/game-steam-openid.test.ts`
Expected: all pass (existing two-argument calls produce the same URL as before).

- [ ] **Step 5: Thread it through `games.ts`**

1. Add `parseSteamConnectReturn` and `steamConnectSettingsPath` to the existing import from `../lib/game-steam-openid`.
2. `/steam/connect` handler — read the query and pass the target:

```ts
	.get("/steam/connect", async ({ user, request, query, status }) => {
		if (!user) return status(401, "Sign in");
		const origin = webAppOriginForSteamConnect(request);
		const nonce = createSteamConnectNonce();
		const target = parseSteamConnectReturn(query.return);
		const returnTo = buildSteamConnectCallbackUrl(origin, nonce, target);
```

(the rest of that handler is unchanged).
3. `/steam/connect/callback` — right after `queryNonce` is computed:

```ts
		const target = parseSteamConnectReturn(query.return);
```

and change the `expectedReturnTo` line to:

```ts
		const expectedReturnTo = buildSteamConnectCallbackUrl(origin, queryNonce, target);
```

4. Same callback, the two redirects:
   - already linked elsewhere: ``Location: `${origin}${target === "security" ? "/me/settings/security" : "/me/settings/profile"}?steam=already_linked`,``
   - success: ``Location: `${origin}${steamConnectSettingsPath(target)}`,``

- [ ] **Step 6: Run the Steam tests and type-check**

Run (from `apps/server`): `bun test src/lib/game-steam` → all pass.
Run: `./node_modules/.bin/tsc -p apps/server/tsconfig.json --noEmit 2>&1 | grep -E "games.ts|game-steam-openid"` → no output.

- [ ] **Step 7: Commit**

```bash
git add apps/server/src/lib/game-steam-openid.ts apps/server/src/lib/game-steam-openid.test.ts
git add -p apps/server/src/routes/games.ts
git commit -m "feat(server): Steam connect can return to Settings → Security"
```

---

### Task 7: Install UI SDK

**Files:**
- Modify: `apps/web/package.json`, `bun.lock`
- Modify: `packages/ui/src/styles/globals.css` (line 1)

- [ ] **Step 1: Install at exact versions**

Run (from `apps/web`): `bun add --exact @ui-sdk/react @ui-sdk/core`
Expected: both under `dependencies` with exact versions (no `^`), e.g. `"@ui-sdk/react": "0.1.0-beta.24"`.

- [ ] **Step 2: Add the cascade layer** — the file must start:

```css
@import "@ui-sdk/core/layer.css";
@import "tailwindcss";
```

Do **not** import `@ui-sdk/core/web.css`; Sense styles every part itself.

- [ ] **Step 3: Check the dev server still builds** — open `http://localhost:3001/home` in the preview, then `read_console_messages` with `onlyErrors: true`.
Expected: no CSS or module errors. If `@ui-sdk/core/layer.css` doesn't resolve from `packages/ui`, also add `@ui-sdk/core` (same exact version) to `packages/ui/package.json` and run `bun install`.

- [ ] **Step 4: Commit** (stage only the UI SDK lines of the shared `bun.lock` / `package.json`)

```bash
git add -p apps/web/package.json bun.lock packages/ui/src/styles/globals.css
git commit -m "chore(web): add UI SDK"
```

---

### Task 8: Web API helpers, Security nav entry and route

**Files:**
- Create: `apps/web/src/lib/me-security-api.ts`
- Modify: `apps/web/src/lib/me-account-nav.ts`
- Modify: `apps/web/src/components/profile/me-account-nav.tsx`
- Create: `apps/web/src/app/(app)/me/settings/security/page.tsx`
- Create: `apps/web/src/components/profile/settings-security-section.tsx` (first version; Task 12 fills it in)
- Modify: `apps/web/src/components/profile/settings-section-panels.tsx` (remove Passkeys from Profile — **user WIP file**)

- [ ] **Step 1: API helpers** — `apps/web/src/lib/me-security-api.ts`:

```ts
import type { SocialProviderId } from "@/lib/social-sign-in";
import { stillApiOrigin } from "@/lib/still-api-origin";

export type DeviceKind = "laptop" | "desktop" | "phone" | "tablet" | "unknown";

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

export type SignInMethodTile = {
	id: SocialProviderId;
	linkedAt: string | null;
	canRemove: boolean;
};

export type MeSecurityResponse = {
	devices: SecurityDevice[];
	methods: {
		providers: SignInMethodTile[];
		hasPassword: boolean;
		passkeyCount: number;
	};
};

export type SecurityActionResult = { ok: true } | { ok: false; message: string };

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
	const text = (await res.text().catch(() => "")).trim();
	try {
		const parsed = JSON.parse(text) as { message?: unknown };
		if (typeof parsed.message === "string") return parsed.message;
	} catch {
		// Elysia often returns plain-text error bodies.
	}
	return text || fallback;
}

async function deleteSecurity(path: string, fallback: string): Promise<SecurityActionResult> {
	const res = await fetch(`${stillApiOrigin()}/api/me/security${path}`, {
		method: "DELETE",
		credentials: "include",
	});
	if (res.ok) return { ok: true };
	return { ok: false, message: await readErrorMessage(res, fallback) };
}

/** Devices + sign-in methods for Settings → Security; `null` when signed out or failing. */
export async function fetchMeSecurity(): Promise<MeSecurityResponse | null> {
	const res = await fetch(`${stillApiOrigin()}/api/me/security`, { credentials: "include" });
	if (!res.ok) return null;
	return (await res.json()) as MeSecurityResponse;
}

export function signOutDevice(id: string): Promise<SecurityActionResult> {
	return deleteSecurity(`/devices/${encodeURIComponent(id)}`, "Couldn't sign out that device.");
}

export function signOutOtherDevices(): Promise<SecurityActionResult> {
	return deleteSecurity("/devices", "Couldn't sign out your other devices.");
}

export function disconnectSteam(): Promise<SecurityActionResult> {
	return deleteSecurity("/steam", "Couldn't disconnect Steam.");
}

/** Full-page hop: Steam's connect flow goes to Steam and back to Security. */
export function steamConnectHref(): string {
	return `${stillApiOrigin()}/api/games/steam/connect?return=security`;
}
```

(`SocialProviderId` from `@/lib/social-sign-in` already includes `"steam"`.)

- [ ] **Step 2: Nav item** — in `apps/web/src/lib/me-account-nav.ts`, insert after the Appearance entry:

```ts
	{ href: "/me/settings/security", label: "Security" },
```

If `apps/web/src/lib/me-account-nav.test.ts` exists and pins the list or indexes, update it to expect Security right after Appearance, then run `bun test apps/web/src/lib/me-account-nav.test.ts` → pass.

- [ ] **Step 3: Nav icon** — in `me-account-nav.tsx`, check the export with `head -5 packages/ui/src/icons/lock-fill.tsx`, import it (e.g. `import IconLockFill from "@still/ui/icons/lock-fill";`), and add `"/me/settings/security": IconLockFill,` to `ME_ACCOUNT_NAV_ICONS`.

- [ ] **Step 4: Route and first version of the section**

Find the exports first: `grep -rn "export function SettingsSectionPage\|export function MeSettingsSection\|export function MeSettingsPanel" apps/web/src/components/profile`. If `SettingsSectionPage` isn't exported from `settings-section-panels.tsx`, add `export` to it.

`apps/web/src/app/(app)/me/settings/security/page.tsx`:

```tsx
import { SettingsSecuritySection } from "@/components/profile/settings-security-section";

export default function SettingsSecurityPage() {
	return <SettingsSecuritySection />;
}
```

`apps/web/src/components/profile/settings-security-section.tsx` (adjust import paths to what the grep showed):

```tsx
"use client";

import { MePasskeys } from "@/components/profile/me-passkeys";
import { MeSettingsPanel, MeSettingsSection } from "@/components/profile/me-settings-layout";
import { SettingsSectionPage } from "@/components/profile/settings-section-panels";

export function SettingsSecuritySection() {
	return (
		<SettingsSectionPage fillFirst={false}>
			<MeSettingsSection
				className="flex-none"
				description="Sign in without a password, using your device."
				title="Passkeys"
			>
				<MeSettingsPanel className="flex-none">
					<MePasskeys />
				</MeSettingsPanel>
			</MeSettingsSection>
		</SettingsSectionPage>
	);
}
```

- [ ] **Step 5: Remove Passkeys from Profile** — in `settings-section-panels.tsx`, delete the `MeSettingsSection` block titled `"Passkeys"` inside `SettingsProfileSection`, and its `MePasskeys` import if nothing else uses it. Stage only these hunks.

- [ ] **Step 6: Type-check and look**

Run: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep -c "error TS"` → `24`.
Open `http://localhost:3001/me/settings/security` in the preview: the sidebar shows **Security** after Appearance with the lock icon, and the page shows Passkeys. `/me/settings/profile` no longer shows Passkeys.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/lib/me-security-api.ts "apps/web/src/app/(app)/me/settings/security/page.tsx" apps/web/src/components/profile/settings-security-section.tsx
git add -p apps/web/src/lib/me-account-nav.ts apps/web/src/components/profile/me-account-nav.tsx apps/web/src/components/profile/settings-section-panels.tsx
git commit -m "feat(web): Settings Security tab with passkeys"
```

---

### Task 9: Device drawings and the device card

**Files:**
- Create: `apps/web/src/components/profile/security/device-art.tsx`
- Create: `apps/web/src/components/profile/security/device-card.tsx`
- Create only if needed: `apps/web/src/lib/relative-time.ts` (+ `.test.ts`)

- [ ] **Step 1: Look for an existing relative-time formatter**

Run: `grep -rln "RelativeTimeFormat\|formatDistance\|timeAgo" apps/web/src/lib | head`
If one turns an ISO date into "2 hours ago", use it in Step 4 and skip Step 2.

- [ ] **Step 2 (only if none exists): relative time, test first**

`apps/web/src/lib/relative-time.test.ts`:

```ts
import { describe, expect, test } from "bun:test";
import { formatRelativeTime } from "./relative-time";

const now = new Date("2026-12-09T12:00:00Z");

describe("formatRelativeTime", () => {
	test("just now under a minute", () => {
		expect(formatRelativeTime("2026-12-09T11:59:30Z", now)).toBe("Just now");
	});
	test("hours", () => {
		expect(formatRelativeTime("2026-12-09T10:00:00Z", now)).toBe("2 hours ago");
	});
	test("weeks", () => {
		expect(formatRelativeTime("2026-11-18T12:00:00Z", now)).toBe("3 weeks ago");
	});
});
```

Run `bun test apps/web/src/lib/relative-time.test.ts` → FAIL (module missing). Then `apps/web/src/lib/relative-time.ts`:

```ts
const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
	["year", 365 * 24 * 3600],
	["month", 30 * 24 * 3600],
	["week", 7 * 24 * 3600],
	["day", 24 * 3600],
	["hour", 3600],
	["minute", 60],
];

const RELATIVE = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "2 hours ago" for device cards; "Just now" under a minute. */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
	const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
	for (const [unit, size] of UNITS) {
		if (Math.abs(seconds) >= size) return RELATIVE.format(Math.round(seconds / size), unit);
	}
	return "Just now";
}
```

Run again → 3 pass.

- [ ] **Step 3: Device drawings** — `device-art.tsx`. Small inline SVGs; the screen breathes slowly (skipped under reduced motion). Check two theme colour variables exist first (`grep -n "^\s*--color-primary\|^\s*--color-accent" packages/ui/src/styles/globals.css`) and use existing ones if these names differ.

```tsx
"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";

import type { DeviceKind } from "@/lib/me-security-api";

type ScreenProps = {
	gradientId: string;
	x: number;
	y: number;
	width: number;
	height: number;
	rx: number;
	delay: number;
};

/** Screen glass with a slow brightness breathe — the "device is on" cue. */
function Screen({ gradientId, x, y, width, height, rx, delay }: ScreenProps) {
	const reduceMotion = useReducedMotion();
	return (
		<motion.rect
			animate={reduceMotion ? undefined : { opacity: [0.7, 1, 0.7] }}
			fill={`url(#${gradientId})`}
			height={height}
			rx={rx}
			transition={{ duration: 4, ease: "easeInOut", repeat: Number.POSITIVE_INFINITY, delay }}
			width={width}
			x={x}
			y={y}
		/>
	);
}

const BODY_FILL = "var(--color-muted-foreground)";

/** Decorative drawing for a device card; the card text carries the meaning. */
export function DeviceArt({ kind, delay = 0 }: { kind: DeviceKind; delay?: number }) {
	const gradientId = `device-screen-${useId().replaceAll(":", "")}`;
	const gradient = (
		<defs>
			<linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="1">
				<stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.55" />
				<stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.55" />
			</linearGradient>
		</defs>
	);
	const screen = (x: number, y: number, width: number, height: number, rx: number) => (
		<Screen delay={delay} gradientId={gradientId} height={height} rx={rx} width={width} x={x} y={y} />
	);

	switch (kind) {
		case "phone":
			return (
				<svg aria-hidden className="h-16 w-auto" viewBox="0 0 36 64">
					{gradient}
					<rect fill={BODY_FILL} fillOpacity="0.25" height="64" rx="9" width="36" />
					{screen(3, 4, 30, 56, 6)}
				</svg>
			);
		case "tablet":
			return (
				<svg aria-hidden className="h-16 w-auto" viewBox="0 0 52 66">
					{gradient}
					<rect fill={BODY_FILL} fillOpacity="0.25" height="66" rx="9" width="52" />
					{screen(4, 4, 44, 58, 5)}
				</svg>
			);
		case "desktop":
			return (
				<svg aria-hidden className="h-16 w-auto" viewBox="0 0 92 70">
					{gradient}
					<rect fill={BODY_FILL} fillOpacity="0.25" height="54" rx="7" width="92" />
					{screen(4, 4, 84, 46, 4)}
					<rect fill={BODY_FILL} fillOpacity="0.3" height="10" width="10" x="41" y="54" />
					<rect fill={BODY_FILL} fillOpacity="0.3" height="4" rx="2" width="36" x="28" y="64" />
				</svg>
			);
		case "laptop":
			return (
				<svg aria-hidden className="h-16 w-auto" viewBox="0 0 92 58">
					{gradient}
					<rect fill={BODY_FILL} fillOpacity="0.25" height="50" rx="7" width="76" x="8" />
					{screen(12, 4, 68, 42, 4)}
					<rect fill={BODY_FILL} fillOpacity="0.35" height="7" rx="3" width="92" y="51" />
				</svg>
			);
		default:
			return (
				<svg aria-hidden className="h-16 w-auto" viewBox="0 0 70 54">
					{gradient}
					<rect fill={BODY_FILL} fillOpacity="0.25" height="54" rx="8" width="70" />
					{screen(4, 4, 62, 46, 5)}
				</svg>
			);
	}
}
```

- [ ] **Step 4: Check the UI SDK Alert Dialog API in the installed version**

Run: `ls node_modules/@ui-sdk/react/dist | grep -i alert` then `grep -n "action\|value\|onOpenChange" node_modules/@ui-sdk/react/dist/alert-dialog*.d.ts | head -20`
Confirm `AlertDialogClose` accepts `value` and an async `action` (the dialog stays open until it settles). If `action` is missing, use a controlled `open` state and a UI SDK `Button` whose async `onClick` closes the dialog on success; keep the classes below.

- [ ] **Step 5: Device card** — `device-card.tsx`. It also exports the pill and dialog classes the other Security components share.

```tsx
"use client";

import {
	AlertDialog,
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { useReducedMotion } from "motion/react";

import { DeviceArt } from "@/components/profile/security/device-art";
import type { SecurityDevice } from "@/lib/me-security-api";
import { formatRelativeTime } from "@/lib/relative-time";

const COUNTRY_NAMES = new Intl.DisplayNames(["en"], { type: "region" });

const PILL_CLASS =
	"inline-flex h-9 cursor-pointer items-center justify-center rounded-full px-4 font-medium text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-foreground/35 data-pending:opacity-70 aria-disabled:cursor-not-allowed aria-disabled:opacity-45";

export const DESTRUCTIVE_PILL_CLASS = `${PILL_CLASS} bg-background text-destructive [@media(hover:hover)]:hover:bg-destructive/10`;
export const SECONDARY_PILL_CLASS = `${PILL_CLASS} bg-background text-foreground [@media(hover:hover)]:hover:bg-background/70`;

export const DIALOG_BACKDROP_CLASS =
	"fixed inset-0 z-[249] bg-black/60 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none";
export const DIALOG_CONTENT_CLASS =
	"fixed top-1/2 left-1/2 z-[250] w-[min(92vw,28rem)] -translate-x-1/2 -translate-y-1/2 rounded-[2rem] bg-card p-6 text-foreground transition-[opacity,scale] duration-200 data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0 motion-reduce:transition-none";

/** "Milan, Italy", "Italy", "Milan" or null. */
export function devicePlace(device: Pick<SecurityDevice, "city" | "country">): string | null {
	const country = device.country ? (COUNTRY_NAMES.of(device.country) ?? device.country) : null;
	if (device.city && country) return `${device.city}, ${country}`;
	return device.city ?? country;
}

function LiveDot() {
	const reduceMotion = useReducedMotion();
	return (
		<span aria-hidden className="relative flex size-2 shrink-0">
			{reduceMotion ? null : (
				<span className="absolute inline-flex size-full animate-ping rounded-full bg-green-500/60" />
			)}
			<span className="relative inline-flex size-2 rounded-full bg-green-500" />
		</span>
	);
}

type DeviceCardProps = {
	device: SecurityDevice;
	index: number;
	/** Resolves once the server signed the device out; throws to keep the dialog open. */
	onSignOut: (device: SecurityDevice) => Promise<void>;
};

/** One signed-in device: drawing, name, live dot or last active, place, sign out. */
export function DeviceCard({ device, index, onSignOut }: DeviceCardProps) {
	const place = devicePlace(device);
	const when = device.current ? "This device" : formatRelativeTime(device.lastActiveAt);

	return (
		<div className="flex h-full flex-col rounded-[1.25rem] bg-background p-4">
			<div className="flex h-20 items-end justify-center">
				<DeviceArt delay={index * 0.6} kind={device.kind} />
			</div>
			<p className="mt-3 truncate font-semibold text-base">{device.label}</p>
			<p className="mt-0.5 flex items-center gap-2 text-muted-foreground text-sm">
				{device.current ? <LiveDot /> : null}
				<span className="truncate">
					{when}
					{place ? ` · ${place}` : ""}
				</span>
			</p>
			{device.current ? null : (
				<AlertDialog>
					<AlertDialogTrigger className={`${DESTRUCTIVE_PILL_CLASS} mt-3 self-start`} type="button">
						Sign out
					</AlertDialogTrigger>
					<AlertDialogBackdrop className={DIALOG_BACKDROP_CLASS} />
					<AlertDialogContent className={DIALOG_CONTENT_CLASS}>
						<AlertDialogTitle className="font-semibold text-lg">
							Sign out of {device.label}?
						</AlertDialogTitle>
						<AlertDialogDescription className="mt-2 text-muted-foreground text-sm">
							It can take up to 5 minutes to sign out everywhere.
						</AlertDialogDescription>
						<div className="mt-6 flex justify-end gap-2">
							<AlertDialogClose className={SECONDARY_PILL_CLASS}>Cancel</AlertDialogClose>
							<AlertDialogClose
								action={() => onSignOut(device)}
								className={DESTRUCTIVE_PILL_CLASS}
								value="confirm"
							>
								Sign out
							</AlertDialogClose>
						</div>
					</AlertDialogContent>
				</AlertDialog>
			)}
		</div>
	);
}
```

- [ ] **Step 6: Type-check** — web error count stays `24`.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/components/profile/security/device-art.tsx apps/web/src/components/profile/security/device-card.tsx
# plus apps/web/src/lib/relative-time.ts and its test if you created them
git commit -m "feat(web): device drawings and device card for Security"
```

---

### Task 10: Devices panel with exit animation

**Files:**
- Create: `apps/web/src/components/profile/security/devices-panel.tsx`

- [ ] **Step 1: Implement**

```tsx
"use client";

import {
	AlertDialog,
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";

import {
	DESTRUCTIVE_PILL_CLASS,
	DeviceCard,
	DIALOG_BACKDROP_CLASS,
	DIALOG_CONTENT_CLASS,
	SECONDARY_PILL_CLASS,
} from "@/components/profile/security/device-card";
import { type SecurityDevice, signOutDevice, signOutOtherDevices } from "@/lib/me-security-api";

const SIGN_OUT_EXIT = { opacity: 0, scale: 0.85, y: 6, filter: "blur(6px)" };
const EASE_OUT = [0.32, 0.72, 0, 1] as const;

type DevicesPanelProps = {
	devices: SecurityDevice[];
	onDevicesChange: (next: SecurityDevice[]) => void;
};

function otherDevicesLabel(count: number): string {
	return count === 1 ? "1 other device" : `${count} other devices`;
}

export function DevicesPanel({ devices, onDevicesChange }: DevicesPanelProps) {
	const reduceMotion = useReducedMotion();
	const others = devices.filter((d) => !d.current);

	const handleSignOut = async (device: SecurityDevice) => {
		const result = await signOutDevice(device.id);
		if (!result.ok) {
			toast.error(result.message);
			throw new Error(result.message);
		}
		onDevicesChange(devices.filter((d) => d.id !== device.id));
	};

	const handleSignOutOthers = async () => {
		const result = await signOutOtherDevices();
		if (!result.ok) {
			toast.error(result.message);
			throw new Error(result.message);
		}
		onDevicesChange(devices.filter((d) => d.current));
		toast.success("Signed out of your other devices");
	};

	return (
		<div className="flex flex-col gap-4">
			<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				<AnimatePresence initial={false} mode="popLayout">
					{devices.map((device, index) => (
						<motion.li
							exit={reduceMotion ? { opacity: 0 } : SIGN_OUT_EXIT}
							key={device.id}
							layout={!reduceMotion}
							transition={{ duration: reduceMotion ? 0 : 0.28, ease: EASE_OUT }}
						>
							<DeviceCard device={device} index={index} onSignOut={handleSignOut} />
						</motion.li>
					))}
				</AnimatePresence>
			</ul>

			{others.length > 0 ? (
				<AlertDialog>
					<AlertDialogTrigger className={`${DESTRUCTIVE_PILL_CLASS} self-end`} type="button">
						Sign out all other devices
					</AlertDialogTrigger>
					<AlertDialogBackdrop className={DIALOG_BACKDROP_CLASS} />
					<AlertDialogContent className={DIALOG_CONTENT_CLASS}>
						<AlertDialogTitle className="font-semibold text-lg">
							Sign out of {otherDevicesLabel(others.length)}?
						</AlertDialogTitle>
						<AlertDialogDescription className="mt-2 text-muted-foreground text-sm">
							You'll stay signed in here. It can take up to 5 minutes to sign out everywhere.
						</AlertDialogDescription>
						<div className="mt-6 flex justify-end gap-2">
							<AlertDialogClose className={SECONDARY_PILL_CLASS}>Cancel</AlertDialogClose>
							<AlertDialogClose
								action={handleSignOutOthers}
								className={DESTRUCTIVE_PILL_CLASS}
								value="confirm"
							>
								Sign out all
							</AlertDialogClose>
						</div>
					</AlertDialogContent>
				</AlertDialog>
			) : null}
		</div>
	);
}
```

- [ ] **Step 2: Type-check** — web error count stays `24`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/components/profile/security/devices-panel.tsx
git commit -m "feat(web): devices panel with sign out and exit animation"
```

---

### Task 11: Sign-in methods panel (logo grid + password row)

**Files:**
- Create: `apps/web/src/components/profile/security/sign-in-method-tile.tsx`
- Create: `apps/web/src/components/profile/security/sign-in-methods-panel.tsx`

- [ ] **Step 1: Check the UI SDK Menu / Tooltip / Button API in the installed version**

Run: `grep -n "onClick\|onSelect\|onAction\|highlighted\|render\|destructive" node_modules/@ui-sdk/react/dist/menu*.d.ts node_modules/@ui-sdk/react/dist/tooltip*.d.ts | head -30`
Note: how a `MenuItem` reports selection (`onClick` on the item, or `onAction(value)` on `Menu`), the highlighted-item attribute (`data-highlighted` or `data-active`), and whether `TooltipTrigger` takes `render`. Use the real names in Step 2; the behaviour stays the same.

- [ ] **Step 2: Tile** — `sign-in-method-tile.tsx`:

```tsx
"use client";

import { cn } from "@still/ui/lib/utils";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { motion, useReducedMotion } from "motion/react";

import { SocialProviderIcon } from "@/components/auth/social-provider-icon";
import type { SignInMethodTile as Tile } from "@/lib/me-security-api";
import { socialProviderLabel } from "@/lib/social-sign-in";

const LINKED_DATE = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

const TILE_CLASS =
	"flex w-full cursor-pointer flex-col items-center gap-2 rounded-[1.25rem] bg-background px-2 py-4 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-foreground/35 [@media(hover:hover)]:hover:bg-background/70";

const MENU_CLASS =
	"z-[250] min-w-48 rounded-2xl bg-popover p-1.5 text-popover-foreground transition-[opacity,scale] duration-150 data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0 motion-reduce:transition-none";

const MENU_ROW_CLASS = "flex w-full rounded-xl px-3 py-2 text-left text-sm outline-none";

type SignInMethodTileProps = {
	tile: Tile;
	/** Play the just-linked animation once (from `?linked=<id>`). */
	celebrate: boolean;
	onConnect: (id: Tile["id"]) => void;
	onDisconnect: (id: Tile["id"]) => void;
};

function ProviderMark({ tile, celebrate }: { tile: Tile; celebrate: boolean }) {
	const reduceMotion = useReducedMotion();
	const linked = tile.linkedAt !== null;
	const animate = celebrate && !reduceMotion;
	return (
		<span className="relative flex size-10 items-center justify-center rounded-xl bg-card">
			<motion.span
				animate={animate ? { filter: "grayscale(0)", opacity: 1, scale: [1, 1.12, 1] } : undefined}
				className={cn("flex", !linked && "opacity-45 grayscale")}
				initial={animate ? { filter: "grayscale(1)", opacity: 0.45 } : false}
				transition={{ duration: 0.5, ease: "easeOut" }}
			>
				<SocialProviderIcon className="size-6" provider={tile.id} />
			</motion.span>
			{linked ? (
				<motion.span
					animate={{ scale: 1 }}
					aria-hidden
					className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-green-500 font-bold text-[10px] text-black"
					initial={animate ? { scale: 0 } : false}
					transition={{ delay: 0.35, type: "spring", stiffness: 500, damping: 18 }}
				>
					✓
				</motion.span>
			) : null}
		</span>
	);
}

/** One provider on the Security logo grid: connect when greyed, menu when linked. */
export function SignInMethodTile({ tile, celebrate, onConnect, onDisconnect }: SignInMethodTileProps) {
	const label = socialProviderLabel(tile.id);

	if (!tile.linkedAt) {
		return (
			<button
				aria-label={`Connect ${label}`}
				className={TILE_CLASS}
				onClick={() => onConnect(tile.id)}
				type="button"
			>
				<ProviderMark celebrate={false} tile={tile} />
				<span className="text-muted-foreground text-sm">{label}</span>
			</button>
		);
	}

	const linkedOn = LINKED_DATE.format(new Date(tile.linkedAt));
	return (
		<Menu>
			<MenuTrigger aria-label={`${label}, connected ${linkedOn}`} className={TILE_CLASS} type="button">
				<ProviderMark celebrate={celebrate} tile={tile} />
				<span className="font-semibold text-sm">{label}</span>
			</MenuTrigger>
			<MenuContent align="center" className={MENU_CLASS} side="bottom" sideOffset={6}>
				<p className="px-3 py-2 text-muted-foreground text-xs">Connected {linkedOn}</p>
				{tile.canRemove ? (
					<MenuItem
						className={cn(MENU_ROW_CLASS, "cursor-pointer text-destructive data-highlighted:bg-destructive/10")}
						destructive
						onClick={() => onDisconnect(tile.id)}
						value="disconnect"
					>
						Disconnect
					</MenuItem>
				) : (
					<Tooltip>
						<TooltipTrigger
							aria-disabled="true"
							className={cn(MENU_ROW_CLASS, "cursor-not-allowed text-muted-foreground")}
							type="button"
						>
							Disconnect
						</TooltipTrigger>
						<TooltipContent className="z-[260] max-w-60 rounded-xl bg-foreground px-3 py-2 text-background text-xs">
							{label} is your only way to sign in. Add a password or passkey first.
						</TooltipContent>
					</Tooltip>
				)}
			</MenuContent>
		</Menu>
	);
}
```

- [ ] **Step 3: Check the password-reset call and page**

Run: `grep -n "requestPasswordReset\|forgetPassword\|redirectTo" apps/web/src/components/auth/forgot-password-form.tsx` and `ls "apps/web/src/app/(auth)"`.
Use the same client method and `redirectTo` path that `forgot-password-form.tsx` uses in Step 4.

- [ ] **Step 4: Panel** — `sign-in-methods-panel.tsx` (swap `requestPasswordReset` / `/reset-password` for what Step 3 found):

```tsx
"use client";

import {
	AlertDialog,
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import { useState } from "react";
import { toast } from "sonner";

import {
	DESTRUCTIVE_PILL_CLASS,
	DIALOG_BACKDROP_CLASS,
	DIALOG_CONTENT_CLASS,
	SECONDARY_PILL_CLASS,
} from "@/components/profile/security/device-card";
import { SignInMethodTile } from "@/components/profile/security/sign-in-method-tile";
import { authClient } from "@/lib/auth-client";
import {
	disconnectSteam,
	type MeSecurityResponse,
	type SecurityActionResult,
	steamConnectHref,
} from "@/lib/me-security-api";
import { type SocialProviderId, socialProviderLabel } from "@/lib/social-sign-in";

const SECURITY_PATH = "/me/settings/security";
const LIST_FORMAT = new Intl.ListFormat("en");

type SignInMethodsPanelProps = {
	methods: MeSecurityResponse["methods"];
	email: string;
	celebrate: SocialProviderId | null;
	/** Re-fetch after a change (unlinking changes `canRemove` on the others). */
	onChanged: () => Promise<void>;
};

async function disconnectProvider(id: SocialProviderId): Promise<SecurityActionResult> {
	if (id === "steam") return disconnectSteam();
	const { error } = await authClient.unlinkAccount({ providerId: id });
	if (!error) return { ok: true };
	return { ok: false, message: error.message ?? `Couldn't disconnect ${socialProviderLabel(id)}.` };
}

function passwordStatus(methods: SignInMethodsPanelProps["methods"]): string {
	if (methods.hasPassword) return "Set";
	const linked = methods.providers.filter((p) => p.linkedAt).map((p) => socialProviderLabel(p.id));
	return linked.length > 0 ? `Not set — you sign in with ${LIST_FORMAT.format(linked)}` : "Not set";
}

export function SignInMethodsPanel({ methods, email, celebrate, onChanged }: SignInMethodsPanelProps) {
	const [confirming, setConfirming] = useState<SocialProviderId | null>(null);
	const confirmingLabel = confirming ? socialProviderLabel(confirming) : "";

	const handleConnect = async (id: SocialProviderId) => {
		if (id === "steam") {
			window.location.assign(steamConnectHref());
			return;
		}
		const origin = window.location.origin;
		const { error } = await authClient.linkSocial({
			provider: id,
			callbackURL: `${origin}${SECURITY_PATH}?linked=${id}`,
			errorCallbackURL: `${origin}${SECURITY_PATH}`,
		});
		if (error) toast.error(`Couldn't connect ${socialProviderLabel(id)}. Try again.`);
	};

	const handleDisconnect = async () => {
		if (!confirming) return;
		const result = await disconnectProvider(confirming);
		if (!result.ok) {
			toast.error(result.message);
			throw new Error(result.message);
		}
		toast.success(`${socialProviderLabel(confirming)} disconnected`);
		await onChanged();
	};

	const sendPasswordEmail = async () => {
		const { error } = await authClient.requestPasswordReset({
			email,
			redirectTo: `${window.location.origin}/reset-password`,
		});
		if (error) {
			toast.error("Couldn't send the email. Try again.");
			return;
		}
		toast.success(
			methods.hasPassword
				? "Check your email for a link to change your password."
				: "Check your email for a link to set your password.",
		);
	};

	return (
		<div className="flex flex-col gap-3">
			<ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
				{methods.providers.map((tile) => (
					<li key={tile.id}>
						<SignInMethodTile
							celebrate={celebrate === tile.id}
							onConnect={handleConnect}
							onDisconnect={setConfirming}
							tile={tile}
						/>
					</li>
				))}
			</ul>

			<div className="flex items-center gap-3 rounded-[1.25rem] bg-background px-4 py-3">
				<div className="min-w-0 flex-1">
					<p className="font-semibold text-sm">Password</p>
					<p className="truncate text-muted-foreground text-xs">{passwordStatus(methods)}</p>
				</div>
				<Button
					className={SECONDARY_PILL_CLASS}
					disabled={!email}
					onClick={sendPasswordEmail}
					pendingAnnouncement="Sending email"
				>
					{methods.hasPassword ? "Change password" : "Set a password"}
				</Button>
			</div>

			<AlertDialog
				onOpenChange={(open) => {
					if (!open) setConfirming(null);
				}}
				open={confirming !== null}
			>
				<AlertDialogBackdrop className={DIALOG_BACKDROP_CLASS} />
				<AlertDialogContent className={DIALOG_CONTENT_CLASS}>
					<AlertDialogTitle className="font-semibold text-lg">
						Disconnect {confirmingLabel}?
					</AlertDialogTitle>
					<AlertDialogDescription className="mt-2 text-muted-foreground text-sm">
						{confirming === "steam"
							? "You won't be able to sign in with Steam, and game sync stops. Games already in your diary stay."
							: `You won't be able to sign in with ${confirmingLabel} anymore.`}
					</AlertDialogDescription>
					<div className="mt-6 flex justify-end gap-2">
						<AlertDialogClose className={SECONDARY_PILL_CLASS}>Cancel</AlertDialogClose>
						<AlertDialogClose action={handleDisconnect} className={DESTRUCTIVE_PILL_CLASS} value="confirm">
							Disconnect
						</AlertDialogClose>
					</div>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
```

- [ ] **Step 5: Type-check** — web error count stays `24`.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/profile/security/sign-in-method-tile.tsx apps/web/src/components/profile/security/sign-in-methods-panel.tsx
git commit -m "feat(web): sign-in methods logo grid with link, unlink and password row"
```

---

### Task 12: Compose the Security page

**Files:**
- Modify: `apps/web/src/components/profile/settings-security-section.tsx`

- [ ] **Step 1: Replace the first version** (fix import paths to match Task 8 Step 4's grep):

```tsx
"use client";

import { useCallback, useEffect, useState } from "react";

import { MePasskeys } from "@/components/profile/me-passkeys";
import { MeSettingsPanel, MeSettingsSection } from "@/components/profile/me-settings-layout";
import { MeSteamConnectNotice } from "@/components/profile/me-steam-connect-notice";
import { DevicesPanel } from "@/components/profile/security/devices-panel";
import { SignInMethodsPanel } from "@/components/profile/security/sign-in-methods-panel";
import { SettingsSectionPage } from "@/components/profile/settings-section-panels";
import { authClient } from "@/lib/auth-client";
import { fetchMeSecurity, type MeSecurityResponse } from "@/lib/me-security-api";
import { SOCIAL_PROVIDER_IDS, type SocialProviderId } from "@/lib/social-sign-in";

function isProviderId(value: string | null): value is SocialProviderId {
	return value !== null && (SOCIAL_PROVIDER_IDS as readonly string[]).includes(value);
}

/** Reads `?linked=<id>` once, then removes it so a refresh doesn't replay the animation. */
function useJustLinkedProvider(): SocialProviderId | null {
	const [linked, setLinked] = useState<SocialProviderId | null>(null);
	useEffect(() => {
		const url = new URL(window.location.href);
		const value = url.searchParams.get("linked");
		if (!isProviderId(value)) return;
		setLinked(value);
		url.searchParams.delete("linked");
		window.history.replaceState(window.history.state, "", url);
	}, []);
	return linked;
}

function SecurityLoading({ failed, onRetry }: { failed: boolean; onRetry: () => Promise<void> }) {
	if (failed) {
		return (
			<div className="flex items-center justify-between gap-3 text-muted-foreground text-sm">
				<span>Couldn't load this right now.</span>
				<button
					className="font-medium text-foreground underline-offset-4 [@media(hover:hover)]:hover:underline"
					onClick={() => void onRetry()}
					type="button"
				>
					Try again
				</button>
			</div>
		);
	}
	return (
		<div aria-hidden className="h-28 animate-pulse rounded-[1.25rem] bg-background motion-reduce:animate-none" />
	);
}

/** Settings → Security: sign-in methods, passkeys, devices. */
export function SettingsSecuritySection() {
	const { data: sessionData } = authClient.useSession();
	const [security, setSecurity] = useState<MeSecurityResponse | null>(null);
	const [failed, setFailed] = useState(false);
	const justLinked = useJustLinkedProvider();

	const load = useCallback(async () => {
		const next = await fetchMeSecurity();
		setFailed(next === null);
		if (next) setSecurity(next);
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	return (
		<SettingsSectionPage fillFirst={false}>
			<MeSteamConnectNotice />
			<MeSettingsSection
				className="flex-none"
				description="Ways you can get into Sense. Keep at least one."
				title="Sign-in methods"
			>
				<MeSettingsPanel className="flex-none">
					{security ? (
						<SignInMethodsPanel
							celebrate={justLinked}
							email={sessionData?.user.email ?? ""}
							methods={security.methods}
							onChanged={load}
						/>
					) : (
						<SecurityLoading failed={failed} onRetry={load} />
					)}
				</MeSettingsPanel>
			</MeSettingsSection>

			<MeSettingsSection
				className="flex-none"
				description="Sign in without a password, using your device."
				title="Passkeys"
			>
				<MeSettingsPanel className="flex-none">
					<MePasskeys />
				</MeSettingsPanel>
			</MeSettingsSection>

			<MeSettingsSection
				className="flex-none"
				description="Where you're signed in right now."
				title="Devices"
			>
				<MeSettingsPanel className="flex-none">
					{security ? (
						<DevicesPanel
							devices={security.devices}
							onDevicesChange={(devices) =>
								setSecurity((prev) => (prev ? { ...prev, devices } : prev))
							}
						/>
					) : (
						<SecurityLoading failed={failed} onRetry={load} />
					)}
				</MeSettingsPanel>
			</MeSettingsSection>
		</SettingsSectionPage>
	);
}
```

- [ ] **Step 2: Type-check and lint**

Run: `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit 2>&1 | grep -c "error TS"` → `24`.
Run: `./node_modules/.bin/biome check --write apps/web/src/components/profile/security apps/web/src/components/profile/settings-security-section.tsx apps/web/src/lib/me-security-api.ts`

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/components/profile/settings-security-section.tsx
git commit -m "feat(web): compose the Settings Security page"
```

---

### Task 13: Privacy line and browser verification

**Files:**
- Modify: `apps/web/src/lib/legal-policy-bodies.ts` (~line 56, the "Security signals." item)

- [ ] **Step 1: Privacy copy** — replace that string with:

```ts
					"Security signals. Session cookies, tokens, and rough device or browser signals, including the approximate city and country each sign-in comes from so you can recognise your devices in Settings → Security. We use these to keep accounts safe, limit abuse, and keep the service online; the location is deleted when that device signs out or the sign-in expires. Presence and Discord activity only run when you turn them on.",
```

Run `bun test apps/web/src/lib/legal-policy-bodies.test.ts` → pass (update an expectation only if it pins this exact text).

- [ ] **Step 2: Browser checks** (restart the API first; use the preview tab, `read_page` / `find` over screenshots where possible)
  1. Signed in, open `http://localhost:3001/me/settings/security`: three sections render; this device is first with the green dot; `read_console_messages` with `onlyErrors: true` is empty.
  2. Second session: preview tabs share cookies, so create the second session outside the browser — `curl` against `/api/auth/sign-in/email` with a dev seed account from the project's seed or fixture files if one exists; otherwise ask the user to sign in once on their phone. Reload Security → a second card appears → **Sign out** → confirm → the card shrinks, blurs and leaves; reload → it's gone.
  3. Logo grid: unlinked tiles are grey; a linked tile opens the menu with "Connected <date>". With one method only, Disconnect is shown disabled and the tooltip text appears on hover or focus.
  4. Steam: tap the grey Steam tile → the browser goes to `steamcommunity.com` (stop there; finishing needs the user's own Steam login).
  5. Mobile: `resize_window` preset `mobile` → device cards in one column, tiles in three columns, nothing overflows; then `resize_window` preset `desktop`.
  6. `curl -s -o /dev/null -w "%{http_code}\n" -X DELETE http://localhost:3001/api/me/security/steam` → `401` without a cookie.
  7. Reduced motion can't be emulated from the preview tools: confirm by reading that every animated element is gated on `useReducedMotion()` or `motion-reduce:`; tell the user it wasn't checked live.
- [ ] **Step 3: Production geo note** — localhost can't prove the geo headers reach the API. Put this line in the final commit body and in the wrap-up to the user: "After deploy, sign in on production and check a new device card shows a city; if it doesn't, forward `cf-ipcity` / `cf-ipcountry` and `x-vercel-ip-*` from the web proxy to the API."
- [ ] **Step 4: Commit**

```bash
git add -p apps/web/src/lib/legal-policy-bodies.ts
git commit -m "docs(privacy): mention sign-in location on device cards"
```

---

## Self-review

- **Spec coverage:** Security tab and nav (Task 8); logo grid with link, unlink and lock (Tasks 4, 11); password row (Task 11); passkeys moved (Tasks 8, 12); device cards with drawing, live dot, place and last active (Tasks 3, 9); sign out one / all others with exit animation (Tasks 5, 10); 5-minute note (Tasks 9, 10); session geo and migration 0058 (Tasks 1, 2); `GET /api/me/security` (Task 5); Steam disconnect with last-method guard (Task 5); Steam return to Security (Task 6); UI SDK install and use (Tasks 7, 9–11); privacy line (Task 13); Discord activity stays in Profile (unchanged — unlinking Discord runs the existing `account.delete.before` hook).
- **Known gap:** proving geo headers reach the API in production — Task 13 Step 3.
- **Type names used across tasks:** `DeviceKind`, `SecurityDevice`, `SignInMethodTile`, `SignInMethodsSummary`, `MeSecurityStore`, `MeSecurityResponse`, `SecurityActionResult`, `DESTRUCTIVE_PILL_CLASS`, `SECONDARY_PILL_CLASS`, `DIALOG_BACKDROP_CLASS`, `DIALOG_CONTENT_CLASS` — each defined once (server types in Tasks 3–5, web types in Task 8, classes in Task 9).
