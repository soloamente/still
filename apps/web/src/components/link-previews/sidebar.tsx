"use client";

import {
	type PageStatus,
	STATUS_LABEL,
	type ToolPage,
	type ToolView,
} from "@/components/link-previews/tool-state";

export function StatusDot({ status }: { status: PageStatus }) {
	if (status === "saved") return null;
	const label = STATUS_LABEL[status];
	return (
		<span
			className="lp-dot"
			data-status={status}
			role="img"
			aria-label={label}
			title={label}
		/>
	);
}

type SidebarProps = {
	pages: ToolPage[];
	statuses: Record<string, PageStatus>;
	view: ToolView;
	onSelect: (view: ToolView) => void;
};

export function Sidebar({ pages, statuses, view, onSelect }: SidebarProps) {
	const groups: string[] = [];
	for (const page of pages) {
		if (!groups.includes(page.entry.group)) groups.push(page.entry.group);
	}
	const showGroupLabels = groups.length > 1;

	const row = (
		key: string,
		label: string,
		target: ToolView,
		isActive: boolean,
		status?: PageStatus,
	) => (
		<button
			key={key}
			type="button"
			className="lp-row"
			aria-current={isActive ? "page" : undefined}
			onClick={() => onSelect(target)}
		>
			<span className="lp-row-label">{label}</span>
			{status ? <StatusDot status={status} /> : null}
		</button>
	);

	return (
		<aside className="lp-sidebar">
			<nav className="lp-nav" aria-label="Link previews">
				{row("all", "All", { kind: "all" }, view.kind === "all")}
				{row(
					"template",
					"Template",
					{ kind: "template" },
					view.kind === "template",
				)}
				{row(
					"catalogue",
					"Catalogue",
					{ kind: "catalogue" },
					view.kind === "catalogue",
				)}
				{groups.map((group) => (
					<div key={group} style={{ display: "contents" }}>
						{showGroupLabels ? (
							<h2 className="lp-group-label">{group}</h2>
						) : null}
						{pages
							.filter((page) => page.entry.group === group)
							.map((page) =>
								row(
									page.entry.id,
									page.entry.path,
									{ kind: "page", id: page.entry.id },
									view.kind === "page" && view.id === page.entry.id,
									statuses[page.entry.id],
								),
							)}
					</div>
				))}
			</nav>
		</aside>
	);
}
