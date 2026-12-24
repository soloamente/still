"use client";

import { cn } from "@still/ui/lib/utils";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";

import { SocialProviderIcon } from "@/components/auth/social-provider-icon";
import type { SignInMethodTile as Tile } from "@/lib/me-security-api";
import { socialProviderLabel } from "@/lib/social-sign-in";

// English to match the surrounding copy; the browser locale gave "Connected 14 ago" in Italian.
const LINKED_DATE = new Intl.DateTimeFormat("en", {
	day: "numeric",
	month: "short",
	year: "numeric",
});

const TILE_CLASS =
	"flex w-full cursor-pointer flex-col items-center gap-2 rounded-[1.25rem] bg-card px-2 py-4 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-foreground/35 [@media(hover:hover)]:hover:bg-foreground/10";

const MENU_CLASS =
	"z-[250] min-w-48 origin-(--transform-origin) rounded-2xl bg-popover p-1.5 text-popover-foreground transition-[opacity,scale] duration-150 data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0 motion-reduce:transition-none";

const MENU_ROW_CLASS =
	"flex w-full rounded-xl px-3 py-2 text-left text-sm outline-none";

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
		<span className="relative flex size-10 items-center justify-center rounded-xl bg-background">
			<motion.span
				animate={
					animate
						? { filter: "grayscale(0)", opacity: 1, scale: [1, 1.12, 1] }
						: undefined
				}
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
					transition={{
						delay: 0.35,
						type: "spring",
						stiffness: 500,
						damping: 18,
					}}
				>
					✓
				</motion.span>
			) : null}
		</span>
	);
}

/** One provider on the Security logo grid: connect when greyed, menu when linked. */
/** Why Disconnect is off: Better Auth keeps the last account row; Steam has its own table. */
function keepReason(id: Tile["id"], label: string): string {
	if (id === "steam") {
		return "Steam is your only way to sign in. Add a password, passkey or another account first.";
	}
	return `${label} is your only connected account. Add a password or connect another account first.`;
}

export function SignInMethodTile({
	tile,
	celebrate,
	onConnect,
	onDisconnect,
}: SignInMethodTileProps) {
	const label = socialProviderLabel(tile.id);
	const reasonId = useId();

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
			<MenuTrigger
				aria-label={`${label}, connected ${linkedOn}`}
				className={TILE_CLASS}
				type="button"
			>
				<ProviderMark celebrate={celebrate} tile={tile} />
				<span className="font-semibold text-sm">{label}</span>
			</MenuTrigger>
			<MenuContent
				align="center"
				className={MENU_CLASS}
				side="bottom"
				sideOffset={6}
			>
				<p className="px-3 py-2 text-muted-foreground text-xs">
					Connected {linkedOn}
				</p>
				{tile.canRemove ? (
					<MenuItem
						className={cn(
							MENU_ROW_CLASS,
							"cursor-pointer text-destructive data-highlighted:bg-destructive/10",
						)}
						destructive
						onSelect={() => onDisconnect(tile.id)}
						value="disconnect"
					>
						Disconnect
					</MenuItem>
				) : (
					<>
						{/* Visible reason instead of a hover tooltip, so keyboard and touch patrons see it too. */}
						<MenuItem
							aria-describedby={reasonId}
							className={cn(
								MENU_ROW_CLASS,
								"cursor-not-allowed text-muted-foreground opacity-60",
							)}
							disabled
							value="disconnect"
						>
							Disconnect
						</MenuItem>
						<p
							className="max-w-60 px-3 pb-2 text-muted-foreground text-xs"
							id={reasonId}
						>
							{keepReason(tile.id, label)}
						</p>
					</>
				)}
			</MenuContent>
		</Menu>
	);
}
