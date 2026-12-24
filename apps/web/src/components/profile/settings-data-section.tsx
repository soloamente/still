"use client";

import { ChevronDownGlyph18 } from "@still/ui/icons/nucleo-ui/ChevronDownGlyph18";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import { type ReactNode, useId, useState } from "react";

import { AnilistImportPanel } from "@/components/profile/anilist-import-panel";
import { LetterboxdImportPanel } from "@/components/profile/letterboxd-import-panel";
import { MeDangerZone } from "@/components/profile/me-danger-zone";
import { MeDataExportPanel } from "@/components/profile/me-data-export-panel";
import {
	SettingsGroup,
	SettingsPage,
} from "@/components/profile/settings-rows";

/** One import source: a row that opens its steps. Stays mounted so picked files survive closing. */
function ImportSource({
	name,
	logo,
	description,
	children,
}: {
	name: string;
	logo: string;
	description: string;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const panelId = useId();
	return (
		<div>
			<button
				type="button"
				aria-expanded={open}
				aria-controls={panelId}
				onClick={() => setOpen((prev) => !prev)}
				className="flex w-full cursor-pointer items-center gap-4 rounded-2xl py-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
			>
				<Image
					src={logo}
					alt=""
					width={44}
					height={44}
					className="size-11 shrink-0 rounded-xl object-cover"
				/>
				<span className="min-w-0 flex-1">
					<span className="block font-medium text-base text-foreground">
						{name}
					</span>
					<span className="mt-0.5 block text-pretty text-muted-foreground text-sm leading-relaxed">
						{description}
					</span>
				</span>
				<span
					aria-hidden
					className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card"
				>
					<ChevronDownGlyph18
						aria-hidden
						className={cn(
							"size-4 transition-transform duration-200 ease-out motion-reduce:transition-none",
							open && "rotate-180",
						)}
					/>
				</span>
			</button>
			<div
				id={panelId}
				inert={!open}
				className={cn(
					"grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
					open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
				)}
			>
				<div className="min-h-0 min-w-0 overflow-hidden">{children}</div>
			</div>
		</div>
	);
}

/** Settings → Data: bring a library in, take it out, or wipe it. */
export function SettingsDataSection() {
	return (
		<SettingsPage>
			<SettingsGroup
				title="Import"
				description="Bring your history from another app."
			>
				<ImportSource
					name="Letterboxd"
					logo="/import-sources/letterboxd.png"
					description="Diary, ratings, watchlist, reviews and liked films."
				>
					<LetterboxdImportPanel variant="settings" />
				</ImportSource>
				<ImportSource
					name="Anilist"
					logo="/import-sources/anilist.png"
					description="Your anime list, as TV shows with episode progress."
				>
					<AnilistImportPanel variant="settings" />
				</ImportSource>
			</SettingsGroup>
			<MeDataExportPanel />
			<MeDangerZone />
		</SettingsPage>
	);
}
