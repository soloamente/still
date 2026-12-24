import { redirect } from "next/navigation";
import { Suspense } from "react";

import { StaffPanelShell } from "@/components/staff/staff-panel-shell";
import { authServer } from "@/lib/auth-server";

const STAFF_ROLES = ["owner", "admin", "moderator", "support"];

/**
 * Staff panel (`StaffPanelShell`: Overview dashboard · Users · Content · Audit). Server-gated on the session `role` string (the admin
 * plugin includes `role` in the get-session payload). Non-staff users are
 * bounced to `/home`. Audit reading is owner/admin-only, so the audit tab is
 * only mounted for those roles (the server also enforces the `audit:read`
 * permission independently).
 */
export default async function StaffPage() {
	const session = await authServer();
	const role = session?.user?.role ?? "user";
	if (!session || !STAFF_ROLES.includes(role)) redirect("/home");

	const canReadAudit = role === "owner" || role === "admin";

	return (
		<Suspense fallback={null}>
			<StaffPanelShell role={role} canReadAudit={canReadAudit} />
		</Suspense>
	);
}
