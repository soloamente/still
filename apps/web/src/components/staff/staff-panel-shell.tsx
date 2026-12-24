"use client";

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@still/ui/components/dropdown-menu";
import { cn } from "@still/ui/lib/utils";
import { Menu, Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { SegmentedPillToolbar } from "@/components/ui/segmented-pill-toolbar";

import { StaffAnalyticsDashboard } from "./staff-analytics-dashboard";
import { StaffAuditTab } from "./staff-audit-tab";
import { StaffFeedbackPanel } from "./staff-feedback-panel";
import { StaffJournalPanel } from "./staff-journal-panel";
import { StaffQuotesPanel } from "./staff-quotes-panel";
import { StaffRoadmapPanel } from "./staff-roadmap-panel";
import {
	STAFF_FILTER_BAND_CLASSNAME,
	StaffTextFilter,
} from "./staff-text-filter";
import { StaffUsersTab } from "./staff-users-tab";

type StaffTab = "overview" | "users" | "content" | "audit";
type ContentView = "journal" | "quotes" | "feedback" | "roadmap";

const CONTENT_OPTIONS = [
	{ id: "journal", label: "Journal" },
	{ id: "quotes", label: "Quotes" },
	{ id: "feedback", label: "Feedback" },
] as const satisfies readonly { id: ContentView; label: string }[];

const ROADMAP_OPTION = { id: "roadmap", label: "Roadmap" } as const;

const CORNER_BUTTON_CLASSNAME =
	"inline-flex size-10 items-center justify-center rounded-full text-foreground outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-foreground/[0.06]";

const MENU_ITEM_CLASSNAME = "px-4 py-2.5 text-[0.9375rem]";

function parseTab(raw: string | null, canReadAudit: boolean): StaffTab {
	if (raw === "users" || raw === "content") return raw;
	if (canReadAudit && (raw === "overview" || raw === "audit")) return raw;
	return canReadAudit ? "overview" : "users";
}

function parseContent(
	raw: string | null,
	canEditRoadmap: boolean,
): ContentView {
	if (canEditRoadmap && raw === "roadmap") return raw;
	return raw === "quotes" || raw === "feedback" ? raw : "journal";
}

/**
 * Staff panel, built on the iPad table reference: one dark surface filling the
 * screen, menu and add buttons in the top corners, a centred pill toolbar,
 * a big band of word filters, then a borderless table. Section and sub-view
 * live in the URL (`?tab=&view=`).
 */
export function StaffPanelShell({
	role,
	canReadAudit,
}: {
	role: string;
	canReadAudit: boolean;
}) {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const tab = parseTab(searchParams.get("tab"), canReadAudit);
	// The server checks this again on every roadmap request.
	const canEditRoadmap = role === "owner" || role === "admin";
	const contentView = parseContent(searchParams.get("view"), canEditRoadmap);
	const contentOptions = canEditRoadmap
		? [...CONTENT_OPTIONS, ROADMAP_OPTION]
		: CONTENT_OPTIONS;

	function setParams(next: Record<string, string>) {
		const params = new URLSearchParams(searchParams.toString());
		for (const [key, value] of Object.entries(next)) params.set(key, value);
		router.replace(`${pathname}?${params.toString()}`, { scroll: false });
	}

	const tabOptions = [
		...(canReadAudit ? [{ id: "overview" as const, label: "Overview" }] : []),
		{ id: "users" as const, label: "Users" },
		{ id: "content" as const, label: "Content" },
		...(canReadAudit ? [{ id: "audit" as const, label: "Audit" }] : []),
	];

	let body: ReactNode;
	if (tab === "overview") {
		body = <StaffAnalyticsDashboard />;
	} else if (tab === "users") {
		body = <StaffUsersTab currentRole={role} />;
	} else if (tab === "audit") {
		body = <StaffAuditTab />;
	} else {
		body = (
			<>
				<div className={STAFF_FILTER_BAND_CLASSNAME}>
					<StaffTextFilter
						aria-label="Content"
						value={contentView}
						options={contentOptions}
						onChange={(view) => setParams({ tab: "content", view })}
					/>
				</div>
				<div className="pb-6">
					{contentView === "journal" ? <StaffJournalPanel /> : null}
					{contentView === "quotes" ? <StaffQuotesPanel /> : null}
					{contentView === "feedback" ? (
						<StaffFeedbackPanel currentRole={role} />
					) : null}
					{contentView === "roadmap" ? <StaffRoadmapPanel /> : null}
				</div>
			</>
		);
	}

	return (
		<div className="fixed inset-0 z-40 overflow-y-auto bg-background p-2 sm:p-4">
			<div className="flex min-h-full flex-col rounded-[1.75rem] bg-card px-3 pt-3 pb-4 sm:rounded-[2rem] sm:px-4">
				<header className="grid grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center gap-3">
					<DropdownMenu>
						<DropdownMenuTrigger
							render={
								<button
									type="button"
									aria-label="Staff menu"
									className={CORNER_BUTTON_CLASSNAME}
								/>
							}
						>
							<Menu className="size-5" strokeWidth={1.75} aria-hidden />
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start" className="min-w-48">
							<DropdownMenuItem
								className={MENU_ITEM_CLASSNAME}
								onClick={() => router.push("/staff/plans")}
							>
								Plans
							</DropdownMenuItem>
							<DropdownMenuItem
								className={MENU_ITEM_CLASSNAME}
								onClick={() => router.push("/home")}
							>
								Back to Sense
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>

					<div className="flex min-w-0 justify-center">
						<SegmentedPillToolbar
							layoutId="staff-panel-tabs"
							aria-label="Staff sections"
							value={tab}
							onChange={(next) => setParams({ tab: next })}
							options={tabOptions}
							className="bg-foreground/[0.05]"
							indicatorClassName="bg-foreground/[0.09]"
							optionClassName="min-h-9 px-5 py-2"
						/>
					</div>

					<DropdownMenu>
						<DropdownMenuTrigger
							render={
								<button
									type="button"
									aria-label="Add"
									className={cn(CORNER_BUTTON_CLASSNAME, "justify-self-end")}
								/>
							}
						>
							<Plus className="size-5" strokeWidth={1.75} aria-hidden />
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className="min-w-48">
							<DropdownMenuItem
								className={MENU_ITEM_CLASSNAME}
								onClick={() => setParams({ tab: "content", view: "journal" })}
							>
								Journal post
							</DropdownMenuItem>
							<DropdownMenuItem
								className={MENU_ITEM_CLASSNAME}
								onClick={() => setParams({ tab: "content", view: "quotes" })}
							>
								Quote
							</DropdownMenuItem>
							{canEditRoadmap ? (
								<DropdownMenuItem
									className={MENU_ITEM_CLASSNAME}
									onClick={() => setParams({ tab: "content", view: "roadmap" })}
								>
									Roadmap feature
								</DropdownMenuItem>
							) : null}
						</DropdownMenuContent>
					</DropdownMenu>
				</header>
				<div className="flex flex-1 flex-col px-1 sm:px-3">{body}</div>
			</div>
		</div>
	);
}
