import { describe, expect, it } from "bun:test";
import { ac, roles, STAFF_ROLES } from "./permissions";

describe("staff permission matrix", () => {
	it("exposes the four staff roles plus the non-staff user role", () => {
		expect(Object.keys(roles).sort()).toEqual([
			"admin",
			"moderator",
			"owner",
			"support",
			"user",
		]);
		expect(STAFF_ROLES).toEqual(["owner", "admin", "moderator", "support"]);
	});

	it("the user role grants no staff permissions", () => {
		// `user` was granted nothing, so better-auth narrows its `authorize`
		// query type to exclude every resource; the cast preserves the runtime
		// assertion (still returns success: false) without weakening the matrix.
		expect(roles.user.authorize({ content: ["hide"] } as never).success).toBe(
			false,
		);
		expect(roles.user.authorize({ user: ["list"] } as never).success).toBe(
			false,
		);
	});

	it("owner can do everything including set-role, impersonate, impersonate-admins, edit, note, pro", () => {
		expect(roles.owner.authorize({ user: ["set-role"] }).success).toBe(true);
		expect(roles.owner.authorize({ user: ["ban"] }).success).toBe(true);
		expect(roles.owner.authorize({ user: ["impersonate"] }).success).toBe(true);
		expect(
			roles.owner.authorize({ user: ["impersonate-admins"] }).success,
		).toBe(true);
		expect(roles.owner.authorize({ user: ["edit"] }).success).toBe(true);
		expect(roles.owner.authorize({ user: ["note"] }).success).toBe(true);
		expect(roles.owner.authorize({ user: ["pro"] }).success).toBe(true);
		expect(roles.owner.authorize({ content: ["delete"] }).success).toBe(true);
		expect(roles.owner.authorize({ audit: ["read"] }).success).toBe(true);
	});

	it("admin can edit/note/pro but not set-role or impersonate", () => {
		expect(roles.admin.authorize({ user: ["ban"] }).success).toBe(true);
		expect(roles.admin.authorize({ user: ["edit"] }).success).toBe(true);
		expect(roles.admin.authorize({ user: ["note"] }).success).toBe(true);
		expect(roles.admin.authorize({ user: ["pro"] }).success).toBe(true);
		expect(roles.admin.authorize({ audit: ["read"] }).success).toBe(true);
		expect(roles.admin.authorize({ user: ["set-role"] }).success).toBe(false);
		expect(roles.admin.authorize({ user: ["impersonate"] }).success).toBe(
			false,
		);
		expect(
			roles.admin.authorize({ user: ["impersonate-admins"] } as never).success,
		).toBe(false);
	});

	it("moderator lacks edit/note/pro/impersonate", () => {
		expect(roles.moderator.authorize({ user: ["edit"] } as never).success).toBe(
			false,
		);
		expect(roles.moderator.authorize({ user: ["note"] } as never).success).toBe(
			false,
		);
		expect(roles.moderator.authorize({ user: ["pro"] } as never).success).toBe(
			false,
		);
		expect(
			roles.moderator.authorize({ user: ["impersonate"] } as never).success,
		).toBe(false);
	});

	it("support lacks edit/note/pro/impersonate", () => {
		expect(roles.support.authorize({ user: ["edit"] } as never).success).toBe(
			false,
		);
		expect(roles.support.authorize({ user: ["note"] } as never).success).toBe(
			false,
		);
		expect(roles.support.authorize({ user: ["pro"] } as never).success).toBe(
			false,
		);
		expect(
			roles.support.authorize({ user: ["impersonate"] } as never).success,
		).toBe(false);
	});

	it("moderator can moderate content but not ban or read audit", () => {
		expect(roles.moderator.authorize({ content: ["delete"] }).success).toBe(
			true,
		);
		expect(roles.moderator.authorize({ content: ["hide"] }).success).toBe(true);
		expect(roles.moderator.authorize({ user: ["ban"] }).success).toBe(false);
		// `moderator` was not granted any `audit` statements, so better-auth
		// narrows its `authorize` query type to exclude the `audit` resource.
		// The cast preserves the runtime assertion (still returns success: false)
		// without changing the permission matrix.
		expect(
			roles.moderator.authorize({ audit: ["read"] } as never).success,
		).toBe(false);
	});

	it("support can hide and list users but cannot delete or ban", () => {
		expect(roles.support.authorize({ content: ["hide"] }).success).toBe(true);
		expect(roles.support.authorize({ user: ["list"] }).success).toBe(true);
		expect(roles.support.authorize({ content: ["delete"] }).success).toBe(
			false,
		);
		expect(roles.support.authorize({ content: ["restore"] }).success).toBe(
			false,
		);
		expect(roles.support.authorize({ user: ["ban"] }).success).toBe(false);
	});

	it("ac includes the better-auth default user statements", () => {
		expect(ac.statements.user).toContain("ban");
	});

	it("owner and admin can read and reply to feedback", () => {
		expect(roles.owner.authorize({ feedback: ["read"] }).success).toBe(true);
		expect(roles.owner.authorize({ feedback: ["reply"] }).success).toBe(true);
		expect(roles.admin.authorize({ feedback: ["read"] }).success).toBe(true);
		expect(roles.admin.authorize({ feedback: ["reply"] }).success).toBe(true);
	});

	it("support can read feedback but not reply", () => {
		expect(roles.support.authorize({ feedback: ["read"] }).success).toBe(true);
		expect(
			roles.support.authorize({ feedback: ["reply"] } as never).success,
		).toBe(false);
	});

	it("only owner and admin can edit the roadmap", () => {
		expect(roles.owner.authorize({ roadmap: ["edit"] }).success).toBe(true);
		expect(roles.admin.authorize({ roadmap: ["edit"] }).success).toBe(true);
		for (const role of [roles.moderator, roles.support, roles.user]) {
			expect(role.authorize({ roadmap: ["edit"] } as never).success).toBe(
				false,
			);
		}
	});

	it("moderator has no feedback access", () => {
		expect(
			roles.moderator.authorize({ feedback: ["read"] } as never).success,
		).toBe(false);
	});
});
