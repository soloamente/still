"use client";

import { cn } from "@still/ui/lib/utils";
import { useState } from "react";

import {
	LANDING_MAIN_PILL_CLASS,
	LandingSignUpLink,
} from "@/app/_marketing/landing-sign-up-link";
import { COMPANION_HERO } from "@/lib/companion-page-copy";
import { companionChromeStoreUrl } from "@/lib/companion-store-urls";

/** Dark, so it reads over any part of a picture. */
const ON_PICTURE_CLASS =
	"bg-black/55 text-foreground [@media(hover:hover)]:hover:bg-black/70";
const NOT_ON_TOUCH = "[@media(pointer:coarse)]:hidden";
const ONLY_ON_TOUCH = "hidden [@media(pointer:coarse)]:inline-flex";

/** Opens the listing in the Chrome Web Store. */
export function AddToChromeLink({ className }: { className?: string }) {
	return (
		<a
			href={companionChromeStoreUrl()}
			target="_blank"
			rel="noopener noreferrer"
			className={cn(LANDING_MAIN_PILL_CLASS, className)}
		>
			{COMPANION_HERO.storeLabel}
		</a>
	);
}

/** Phones and tablets can't install it, so they take the link along instead. */
export function InstallAction() {
	return (
		<>
			<AddToChromeLink className={NOT_ON_TOUCH} />
			<CopyLinkButton />
		</>
	);
}

export function CompanionActions({ hasNote = false }: { hasNote?: boolean }) {
	return (
		<>
			<div className="flex flex-wrap justify-center gap-2">
				<InstallAction />
				<LandingSignUpLink className={ON_PICTURE_CLASS} />
			</div>
			{hasNote ? (
				<p className="mt-4 font-medium font-sans text-foreground text-sm">
					<span className={NOT_ON_TOUCH}>{COMPANION_HERO.storeNote}</span>
					<span className="hidden [@media(pointer:coarse)]:inline">
						{COMPANION_HERO.touchNote}
					</span>
				</p>
			) : null}
		</>
	);
}

type CopyState = "idle" | "copied" | "failed";

function CopyLinkButton() {
	const [state, setState] = useState<CopyState>("idle");
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(
				`${window.location.origin}/companion`,
			);
			setState("copied");
		} catch {
			setState("failed");
		}
	};
	return (
		<button
			type="button"
			onClick={copy}
			className={cn(LANDING_MAIN_PILL_CLASS, ONLY_ON_TOUCH, "min-w-36")}
		>
			<span aria-live="polite">{COMPANION_HERO.copyLabels[state]}</span>
		</button>
	);
}
