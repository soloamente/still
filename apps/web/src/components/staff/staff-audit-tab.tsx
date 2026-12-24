"use client";

import { useEffect, useState } from "react";

import { api } from "@/lib/api";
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

const AUDIT_COLUMNS: StaffTableColumn[] = [
	{ label: "Action" },
	{ label: "Target" },
	{ label: "Reason" },
	{ label: "When", align: "right" },
];
const AUDIT_TEMPLATE =
	"minmax(0,1.2fr) minmax(0,1.6fr) minmax(0,1.6fr) minmax(0,1fr)";

function humanize(value: string): string {
	const spaced = value.replace(/[-_.]+/g, " ").trim();
	return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

type AuditEntry = {
	id: string;
	actorId: string;
	action: string;
	targetType: string;
	targetId: string;
	reason?: string | null;
	createdAt?: string | null;
};

function formatDate(value?: string | null): string {
	if (!value) return "";
	const d = new Date(value);
	return Number.isNaN(d.getTime())
		? ""
		: d.toLocaleString("en-US", {
				month: "short",
				day: "numeric",
				hour: "numeric",
				minute: "2-digit",
			});
}

/**
 * Audit tab: read-only list of recent staff actions. Owner/admin-only (the
 * parent only mounts this for those roles; the server enforces `audit:read`
 * independently). Mirrors the app's `api.api.*` + local-state fetch pattern.
 */
export function StaffAuditTab() {
	const [entries, setEntries] = useState<AuditEntry[]>([]);
	const [loading, setLoading] = useState(true);
	const [filter, setFilter] = useState("all");

	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const res = await api.api.staff.audit.get({ query: { limit: "100" } });
				if (cancelled) return;
				if (res.error) {
					toast.error("Couldn't load audit log");
					return;
				}
				const data = res.data as { entries?: AuditEntry[] } | null;
				setEntries(data?.entries ?? []);
			} catch {
				if (!cancelled) toast.error("Couldn't load audit log");
			} finally {
				if (!cancelled) setLoading(false);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, []);

	const targetTypes = [...new Set(entries.map((e) => e.targetType))].sort();
	const filterOptions = [
		{ id: "all", label: "All" },
		...targetTypes.map((type) => ({ id: type, label: humanize(type) })),
	];
	const visible =
		filter === "all" ? entries : entries.filter((e) => e.targetType === filter);

	return (
		<>
			<div className={STAFF_FILTER_BAND_CLASSNAME}>
				<StaffTextFilter
					aria-label="Audit log"
					value={filter}
					options={filterOptions}
					onChange={setFilter}
				/>
			</div>
			<StaffTable template={AUDIT_TEMPLATE} columns={AUDIT_COLUMNS}>
				{loading ? <StaffTableNote>Loading…</StaffTableNote> : null}
				{!loading && visible.length === 0 ? (
					<StaffTableNote>No audit entries.</StaffTableNote>
				) : null}
				{visible.map((entry) => (
					<StaffTableRow
						key={entry.id}
						columns={AUDIT_COLUMNS}
						cells={[
							humanize(entry.action),
							`${humanize(entry.targetType)} · ${entry.targetId}`,
							entry.reason || "—",
							formatDate(entry.createdAt),
						]}
					/>
				))}
			</StaffTable>
		</>
	);
}
