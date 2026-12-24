"use client";

import { cn } from "@still/ui/lib/utils";
import {
	HoverCard,
	HoverCardArrow,
	HoverCardContent,
	HoverCardTrigger,
} from "@ui-sdk/react/hover-card";
import Link from "next/link";
import {
	type MouseEvent,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";

import { openGuestAccountDialog } from "@/components/auth/guest-account-dialog";
import { usePatronEntitlementsOptional } from "@/components/plans/use-patron-entitlements";
import { MentionCardView } from "@/components/review/mention-card-view";
import { ART_CARD_SURFACE_CLASS } from "@/components/ui/art-card";
import { authClient } from "@/lib/auth-client";
import {
	fetchMentionCard,
	type MentionEntityPart,
	rememberMentionCard,
} from "@/lib/fetch-mention-card";
import type { MentionCard } from "@/lib/mention-card";

const OPEN_DELAY_MS = 300;
const CLOSE_DELAY_MS = 150;

/** A name can wrap; the card belongs to the piece being pointed at, not the box around both. */
function lineIndexAt(element: HTMLElement, x: number, y: number): number {
	const index = [...element.getClientRects()].findIndex(
		(rect) =>
			x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom,
	);
	return Math.max(0, index);
}

/** Small curved pointer, drawn for a card above its name and turned for the other side. */
function CardPointer() {
	return (
		<HoverCardArrow
			render={<span />}
			className="block h-2 w-4.5 text-(--art-card-surface) data-[side=top]:top-full data-[side=bottom]:bottom-full data-[side=bottom]:rotate-180"
		>
			<svg aria-hidden="true" viewBox="0 0 18 8" className="block size-full">
				<path fill="currentColor" d="M0 0H18C13 0 12 8 9 8S5 0 0 0Z" />
			</svg>
		</HoverCardArrow>
	);
}

type MentionHoverCardProps = {
	part: MentionEntityPart;
	className: string;
	/** Replaces following the link, for places where a tag opens something else. */
	onMentionClick?: () => void;
	children: ReactNode;
};

/** A tagged name in a review or comment, with a small card on hover or keyboard focus. */
export function MentionHoverCard({
	part,
	className,
	onMentionClick,
	children,
}: MentionHoverCardProps) {
	const { data: session } = authClient.useSession();
	const entitlements = usePatronEntitlementsOptional();
	const viewer = {
		isSignedIn: Boolean(session?.user),
		canCompareTastes: entitlements?.hasFeature("taste_overlap") ?? false,
	};
	const triggerRef = useRef<HTMLElement | null>(null);
	const lineIndexRef = useRef(0);
	const [anchor] = useState(() => ({
		getBoundingClientRect() {
			const trigger = triggerRef.current;
			return (
				trigger?.getClientRects()[lineIndexRef.current] ??
				trigger?.getBoundingClientRect() ??
				new DOMRect()
			);
		},
	}));
	const [card, setCard] = useState<MentionCard | null>(null);
	const [wantsOpen, setWantsOpen] = useState(false);

	const isOpen = wantsOpen && card !== null;

	// A review sheet listens for Escape on the document. Hearing it first, on the
	// window, lets one press close the card and leave the sheet open.
	useEffect(() => {
		if (!isOpen) return;
		function closeOnEscape(event: KeyboardEvent) {
			if (event.key !== "Escape") return;
			event.stopPropagation();
			setWantsOpen(false);
		}
		window.addEventListener("keydown", closeOnEscape, true);
		return () => window.removeEventListener("keydown", closeOnEscape, true);
	}, [isOpen]);

	/** Starts as soon as the pointer arrives, so the card is usually ready when it opens. */
	function loadCard() {
		fetchMentionCard(part, viewer)
			.then(setCard)
			.catch((error: unknown) => {
				// The link still works without its card.
				console.warn("[mention-card] could not load", error);
			});
	}

	function handleFollowChange(isFollowing: boolean) {
		if (card?.kind !== "member") return;
		const next = { ...card, isFollowing };
		setCard(next);
		rememberMentionCard(part, viewer, next);
	}

	function handleSignInNeeded() {
		// The card sits above every dialog, so it has to go first.
		setWantsOpen(false);
		openGuestAccountDialog();
	}

	function handlePointerEnter(event: PointerEvent) {
		const trigger = triggerRef.current;
		if (trigger && !wantsOpen) {
			lineIndexRef.current = lineIndexAt(trigger, event.clientX, event.clientY);
		}
		loadCard();
	}

	function handleFocus() {
		if (!wantsOpen) lineIndexRef.current = 0;
		loadCard();
	}

	/** Leaving before the card has loaded must not let it open later. */
	function cancelPendingOpen() {
		if (!card) setWantsOpen(false);
	}

	function handleTriggerClick(event: MouseEvent) {
		event.stopPropagation();
		onMentionClick?.();
	}

	const triggerProps = {
		ref: (element: HTMLElement | null) => {
			triggerRef.current = element;
		},
		onClick: handleTriggerClick,
	};

	return (
		<HoverCard
			delay={OPEN_DELAY_MS}
			closeDelay={CLOSE_DELAY_MS}
			open={isOpen}
			onOpenChange={setWantsOpen}
		>
			<HoverCardTrigger
				className={className}
				onPointerEnter={handlePointerEnter}
				onPointerLeave={cancelPendingOpen}
				onFocus={handleFocus}
				onBlur={cancelPendingOpen}
				render={
					onMentionClick ? (
						<button
							type="button"
							{...triggerProps}
							className="inline cursor-pointer bg-transparent p-0"
						/>
					) : (
						<Link href={part.href} {...triggerProps} />
					)
				}
			>
				{children}
			</HoverCardTrigger>
			{card ? (
				<HoverCardContent
					render={<span />}
					anchor={anchor}
					side="top"
					sideOffset={12}
					collisionPadding={12}
					arrowPadding={26}
					// Rows around a tag open the review, so presses must stop here.
					onClick={(event: MouseEvent) => {
						event.stopPropagation();
						triggerRef.current?.click();
					}}
					className={cn(
						"block max-w-[calc(100vw-1.5rem)] cursor-pointer select-none overflow-visible rounded-[1.625rem] border-0 bg-transparent p-0 shadow-[0_18px_40px_-8px_rgb(0_0_0/0.4)] outline-none",
						"origin-(--transform-origin) transition-[opacity,scale] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] data-ending-style:duration-140",
						"data-ending-style:scale-96 data-starting-style:scale-96 data-ending-style:opacity-0 data-starting-style:opacity-0",
						"motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100",
						ART_CARD_SURFACE_CLASS,
					)}
				>
					<CardPointer />
					<MentionCardView
						card={card}
						onFollowChange={handleFollowChange}
						onSignInNeeded={handleSignInNeeded}
					/>
				</HoverCardContent>
			) : null}
		</HoverCard>
	);
}
