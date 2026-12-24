import { BellGlyph18 } from "@still/ui/icons/nucleo-ui/BellGlyph18";
import { ClapperboardGlyph18 } from "@still/ui/icons/nucleo-ui/ClapperboardGlyph18";
import { DatabaseGlyph18 } from "@still/ui/icons/nucleo-ui/DatabaseGlyph18";
import { EyeSlashGlyph18 } from "@still/ui/icons/nucleo-ui/EyeSlashGlyph18";
import { LockGlyph18 } from "@still/ui/icons/nucleo-ui/LockGlyph18";
import { PaintbrushGlyph18 } from "@still/ui/icons/nucleo-ui/PaintbrushGlyph18";
import { PlugGlyph18 } from "@still/ui/icons/nucleo-ui/PlugGlyph18";
import { TicketGlyph18 } from "@still/ui/icons/nucleo-ui/TicketGlyph18";
import { UserGlyph18 } from "@still/ui/icons/nucleo-ui/UserGlyph18";
import type { ReactNode } from "react";

import type { MeAccountNavHref } from "@/lib/me-account-nav";

/** Section marks: Nucleo UI glyphs, the one filled style Settings uses. */
const ICONS: Record<MeAccountNavHref, ReactNode> = {
	"/me/settings/profile": <UserGlyph18 />,
	"/me/settings/privacy": <EyeSlashGlyph18 />,
	"/me/settings/connections": <PlugGlyph18 />,
	"/me/settings/appearance": <PaintbrushGlyph18 />,
	"/me/settings/catalogue": <ClapperboardGlyph18 />,
	"/me/settings/notifications": <BellGlyph18 />,
	"/me/settings/security": <LockGlyph18 />,
	"/me/settings/subscription": <TicketGlyph18 />,
	"/me/settings/data": <DatabaseGlyph18 />,
};

export function MeAccountNavIcon({ href }: { href: MeAccountNavHref }) {
	return (
		<span aria-hidden className="flex size-4.5 shrink-0 opacity-90">
			{ICONS[href]}
		</span>
	);
}
