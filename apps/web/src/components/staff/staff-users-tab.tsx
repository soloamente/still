"use client";

import { Button } from "@still/ui/components/button";
import { cn } from "@still/ui/lib/utils";
import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/api";
import { errorMessage } from "@/lib/staff-error-message";
import { toast } from "@/lib/toast";

import {
	StaffTable,
	type StaffTableColumn,
	StaffTableNote,
	StaffTableRow,
} from "./staff-table";
import {
	STAFF_FILTER_BAND_CLASSNAME,
	StaffTextFilter,
} from "./staff-text-filter";
import { StaffUserDetail } from "./staff-user-detail";

type StaffUser = {
	id: string;
	name?: string | null;
	email?: string | null;
	image?: string | null;
	role?: string | null;
	banned?: boolean | null;
	banExpires?: string | null;
	createdAt?: string | null;
};

type UserFilter = "all" | "staff" | "banned";

const FILTER_OPTIONS = [
	{ id: "all", label: "All" },
	{ id: "staff", label: "Staff" },
	{ id: "banned", label: "Banned" },
] as const satisfies readonly { id: UserFilter; label: string }[];

const USER_COLUMNS: StaffTableColumn[] = [
	{ label: "Name" },
	{ label: "Email" },
	{ label: "Role" },
	{ label: "Joined", align: "right" },
	{ label: "Status", align: "right" },
];
const USER_TEMPLATE =
	"minmax(0,1.3fr) minmax(0,1.7fr) minmax(0,0.8fr) minmax(0,1fr) minmax(0,0.7fr)";

const JOINED_FORMAT = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	year: "numeric",
});

function matchesFilter(user: StaffUser, filter: UserFilter): boolean {
	if (filter === "banned") return Boolean(user.banned);
	if (filter === "staff") return (user.role ?? "user") !== "user";
	return true;
}

const ASSIGNABLE_ROLES = [
	"user",
	"support",
	"moderator",
	"admin",
	"owner",
] as const;

/**
 * Users tab: search + ban/unban + (owner-only) role assignment. Mirrors the
 * app's data pattern (`api.api.*` with `res.data`/`res.error`, local state, and
 * toasts) — the web app does not wire TanStack Query, so we manage
 * loading/refresh by hand.
 */
export function StaffUsersTab({ currentRole }: { currentRole: string }) {
	const canModerate = currentRole === "owner" || currentRole === "admin";
	const canSetRole = currentRole === "owner";

	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<UserFilter>("all");
	const [users, setUsers] = useState<StaffUser[]>([]);
	const [loading, setLoading] = useState(false);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [expandedId, setExpandedId] = useState<string | null>(null);

	// Incremented on every load request; only the response matching the
	// latest token is committed, so out-of-order responses (e.g. a slow
	// earlier search resolving after a faster later one) are ignored.
	const requestTokenRef = useRef(0);

	const load = useCallback(async (q: string) => {
		const token = ++requestTokenRef.current;
		setLoading(true);
		try {
			const res = await api.api.staff.users.get({ query: { q } });
			if (requestTokenRef.current !== token) return;
			if (res.error) {
				toast.error(errorMessage(res.error.value, "Couldn't load users"));
				return;
			}
			const data = res.data as { users?: StaffUser[] } | null;
			setUsers(data?.users ?? []);
		} catch {
			if (requestTokenRef.current === token) {
				toast.error("Couldn't load users");
			}
		} finally {
			if (requestTokenRef.current === token) {
				setLoading(false);
			}
		}
	}, []);

	useEffect(() => {
		const handle = setTimeout(() => {
			void load(query.trim());
		}, 250);
		return () => clearTimeout(handle);
	}, [query, load]);

	async function handleBan(target: StaffUser) {
		setBusyId(target.id);
		try {
			const res = await api.api.staff
				.users({ id: target.id })
				.ban.post({ reason: undefined, expiresInSeconds: undefined });
			if (res.error) {
				toast.error(errorMessage(res.error.value, "Couldn't ban user"));
				return;
			}
			toast.success("User banned");
			await load(query.trim());
		} catch {
			toast.error("Couldn't ban user");
		} finally {
			setBusyId(null);
		}
	}

	async function handleUnban(target: StaffUser) {
		setBusyId(target.id);
		try {
			const res = await api.api.staff.users({ id: target.id }).unban.post();
			if (res.error) {
				toast.error(errorMessage(res.error.value, "Couldn't unban user"));
				return;
			}
			toast.success("User unbanned");
			await load(query.trim());
		} catch {
			toast.error("Couldn't unban user");
		} finally {
			setBusyId(null);
		}
	}

	async function handleSetRole(target: StaffUser, role: string) {
		if (role === (target.role ?? "user")) return;
		setBusyId(target.id);
		try {
			const res = await api.api.staff
				.users({ id: target.id })
				.role.post({ role: role as (typeof ASSIGNABLE_ROLES)[number] });
			if (res.error) {
				toast.error(errorMessage(res.error.value, "Couldn't change role"));
				return;
			}
			toast.success("Role updated");
			await load(query.trim());
		} catch {
			toast.error("Couldn't change role");
		} finally {
			setBusyId(null);
		}
	}

	const visibleUsers = users.filter((u) => matchesFilter(u, filter));
	const isInitialLoad = loading && users.length === 0;

	return (
		<>
			<div className={STAFF_FILTER_BAND_CLASSNAME}>
				<StaffTextFilter
					aria-label="Users"
					value={filter}
					options={FILTER_OPTIONS}
					onChange={setFilter}
				/>
			</div>
			<label className="flex items-center justify-end gap-2 px-3.5 pb-6 text-muted-foreground text-sm">
				<Search className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
				<span className="sr-only">Search users</span>
				<input
					type="search"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="Search"
					className="w-40 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
				/>
			</label>
			<StaffTable template={USER_TEMPLATE} columns={USER_COLUMNS}>
				{isInitialLoad ? <StaffTableNote>Loading…</StaffTableNote> : null}
				{!isInitialLoad && visibleUsers.length === 0 ? (
					<StaffTableNote>No users found.</StaffTableNote>
				) : null}
				{visibleUsers.map((u) => {
					const role = u.role ?? "user";
					const busy = busyId === u.id;
					return (
						<StaffTableRow
							key={u.id}
							columns={USER_COLUMNS}
							isSelected={expandedId === u.id}
							onSelect={() =>
								setExpandedId((prev) => (prev === u.id ? null : u.id))
							}
							cells={[
								u.name || "Unnamed",
								u.email ?? "—",
								capitalizeRole(role),
								u.createdAt ? JOINED_FORMAT.format(new Date(u.createdAt)) : "—",
								<span
									key="status"
									className={cn(u.banned && "text-desert-orange")}
								>
									{u.banned ? "Banned" : "Active"}
								</span>,
							]}
						>
							<div className="flex flex-col gap-3 rounded-2xl bg-foreground/[0.03] p-3">
								{canSetRole || canModerate ? (
									<div className="flex flex-wrap items-center justify-end gap-2">
										{canSetRole ? (
											<select
												value={role}
												disabled={busy}
												onChange={(e) => void handleSetRole(u, e.target.value)}
												className="h-9 rounded-full border-0 bg-foreground/[0.06] px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
												aria-label={`Set role for ${u.email}`}
											>
												{ASSIGNABLE_ROLES.map((r) => (
													<option key={r} value={r}>
														{r}
													</option>
												))}
											</select>
										) : null}
										{canModerate ? (
											u.banned ? (
												<Button
													variant="outline"
													size="sm"
													className="rounded-full border-transparent"
													disabled={busy}
													onClick={() => void handleUnban(u)}
												>
													Unban
												</Button>
											) : (
												<Button
													variant="destructive"
													size="sm"
													className="rounded-full border-transparent"
													disabled={busy}
													onClick={() => void handleBan(u)}
												>
													Ban
												</Button>
											)
										) : null}
									</div>
								) : null}
								<StaffUserDetail
									userId={u.id}
									canEdit={canModerate}
									canNote={canModerate}
									canPro={canModerate}
									canImpersonate={canSetRole}
								/>
							</div>
						</StaffTableRow>
					);
				})}
			</StaffTable>
		</>
	);
}

function capitalizeRole(role: string): string {
	return role.charAt(0).toUpperCase() + role.slice(1);
}
