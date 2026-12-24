"use client";

import { ArrowUpRightGlyph18 } from "@still/ui/icons/nucleo-ui/ArrowUpRightGlyph18";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { GameCouponTicket } from "@/components/games/game-coupon-ticket";
import { MovieDetailBodySection } from "@/components/movie/movie-detail-body-section";
import { soleCheapestOfferId } from "@/lib/game-best-offer";
import { platformLogoDevMarks } from "@/lib/game-platform-logo-dev";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { toast } from "@/lib/toast";

type GameStoreOffer = {
	id: string;
	storeName: string;
	logoUrl: string | null;
	priceText: string | null;
	savingsPercent: number | null;
	href: string | null;
	couponCode?: string | null;
	historicalPriceText?: string | null;
	source?: "itad" | "ggdeals";
};

/**
 * Shop deals keep the IsThereAnyDeal redirect. GG.deals rows keep the game
 * page URL they returned. Any other href is dropped.
 */
function listingHref(href: string | null): string | null {
	if (!href) return null;
	try {
		const url = new URL(href);
		if (url.protocol !== "https:") return null;
		if (url.pathname.length <= 1) return null;
		if (url.hostname === "itad.link" || url.hostname === "gg.deals") {
			return href;
		}
		return null;
	} catch {
		return null;
	}
}

function storeInitials(name: string): string {
	const parts = name.split(/\s+/).filter(Boolean);
	const letters = parts
		.slice(0, 2)
		.map((part) => part[0] ?? "")
		.join("");
	return letters.toUpperCase() || name.slice(0, 2).toUpperCase();
}

function offerLogoUrl(offer: GameStoreOffer): string | null {
	return platformLogoDevMarks([offer.storeName])[0]?.logoUrl ?? offer.logoUrl;
}

/** Settings page that hosts the Games panel with the game store region picker. */
const GAME_STORE_REGION_SETTINGS_HREF = "/me/settings/catalogue";

/** Shared pill shape for the row's buttons (Go to store, disabled). */
const STORE_ROW_PILL_CLASS =
	"inline-flex h-11 shrink-0 select-none items-center gap-2 whitespace-nowrap rounded-full px-4 font-medium text-sm transition-opacity";

const STORE_ROW_FOCUS_CLASS =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Fixed slots so every price shares one vertical line, coupon or not. */
const COUPON_COLUMN_CLASS =
	"flex shrink-0 items-center justify-end sm:w-[12.75rem]";
const PRICE_COLUMN_CLASS =
	"shrink-0 text-right sm:w-[4.75rem] text-foreground tabular-nums";

/**
 * One store in Where to buy — logo · name · coupon · price · Go to store.
 * The coupon and price sit in fixed columns so every price shares one line.
 * A row with no price or no listing ends on a disabled pill that says why.
 */
function GameStoreRow({
	offer,
	priceMissing,
	isBest,
	coverUrl,
	copied,
	onCopyCoupon,
}: {
	offer: GameStoreOffer;
	/** Cheapest named store, when there is more than one to compare. */
	isBest: boolean;
	/** Game cover, shown in the coupon's photo tile. */
	coverUrl: string | null;
	/** Steam with no game store region set — the pill links to Settings to pick one. */
	priceMissing: boolean;
	copied: boolean;
	onCopyCoupon: (code: string) => void;
}) {
	const href = listingHref(offer.href);
	const logoUrl = offerLogoUrl(offer);
	const couponCode = offer.couponCode ?? null;
	const hasDiscount = offer.savingsPercent != null && offer.savingsPercent > 0;

	return (
		<li className="flex min-w-0 flex-wrap items-center gap-3 rounded-3xl bg-background p-2.5 sm:flex-nowrap sm:gap-4 sm:rounded-full">
			{/* Store: logo (or initials) + name, truncating before anything on the right shrinks. */}
			<div className="flex min-w-0 flex-1 items-center gap-3">
				<span
					className={cn(
						"flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full",
						/* Only the initials fallback needs a tile fill; logos sit on the row directly. */
						!logoUrl && "bg-card",
					)}
				>
					{logoUrl ? (
						<Image
							src={tmdbCorsSrc(logoUrl)}
							crossOrigin={tmdbCrossOrigin(logoUrl)}
							alt=""
							width={40}
							height={40}
							/* Logos fill the whole round tile edge to edge (no inset padding). */
							className="size-full rounded-full object-cover"
							unoptimized
						/>
					) : (
						<span className="font-medium text-muted-foreground text-xs">
							{storeInitials(offer.storeName)}
						</span>
					)}
				</span>
				<div className="flex min-w-0 flex-col">
					<span className="text-foreground sm:truncate">{offer.storeName}</span>
					{isBest ? (
						<span className="truncate font-medium text-foreground/80 text-xs">
							Best price
						</span>
					) : null}
					{hasDiscount && !couponCode ? (
						<span className="text-muted-foreground text-xs tabular-nums sm:hidden">
							{offer.savingsPercent}% off
						</span>
					) : null}
					{offer.historicalPriceText ? (
						<span className="truncate text-muted-foreground text-xs tabular-nums">
							Lowest ever {offer.historicalPriceText}
						</span>
					) : null}
				</div>
			</div>

			{/* Coupon · price · action. Empty coupon slots keep the prices in one column. */}
			<div className="contents sm:flex sm:shrink-0 sm:items-center sm:gap-3">
				<div
					className={cn(
						COUPON_COLUMN_CLASS,
						// Phones: the ticket takes its own line under the store.
						couponCode
							? "max-sm:order-last max-sm:basis-full max-sm:justify-center max-sm:pb-1"
							: "max-sm:hidden",
					)}
				>
					{couponCode ? (
						<GameCouponTicket
							code={couponCode}
							savingsPercent={offer.savingsPercent}
							coverUrl={coverUrl}
							copied={copied}
							onCopy={() => onCopyCoupon(couponCode)}
						/>
					) : hasDiscount ? (
						<span className="text-muted-foreground text-sm tabular-nums">
							{offer.savingsPercent}% off
						</span>
					) : null}
				</div>
				{offer.priceText ? (
					<span className={PRICE_COLUMN_CLASS}>{offer.priceText}</span>
				) : (
					<span className={cn(PRICE_COLUMN_CLASS, "max-sm:hidden")} />
				)}
				{href && offer.priceText ? (
					<a
						href={href}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={`Go to ${offer.storeName}, ${offer.priceText}`}
						className={cn(
							STORE_ROW_PILL_CLASS,
							STORE_ROW_FOCUS_CLASS,
							"bg-foreground text-background max-sm:w-11 max-sm:justify-center max-sm:px-0 [@media(hover:hover)]:hover:opacity-85",
						)}
					>
						<span className="max-sm:hidden">Go to store</span>
						<ArrowUpRightGlyph18 className="size-4 sm:hidden" aria-hidden />
					</a>
				) : priceMissing ? (
					/* Actionable: the store region lives in Settings → Catalogue. */
					<Link
						href={GAME_STORE_REGION_SETTINGS_HREF}
						className={cn(
							STORE_ROW_PILL_CLASS,
							STORE_ROW_FOCUS_CLASS,
							"bg-card text-foreground max-sm:basis-full max-sm:justify-center [@media(hover:hover)]:hover:opacity-80",
						)}
					>
						Set game store region
					</Link>
				) : (
					<span
						aria-disabled="true"
						className={cn(
							STORE_ROW_PILL_CLASS,
							"bg-card text-muted-foreground",
						)}
					>
						{offer.priceText ? "Unavailable" : "No listed price"}
					</span>
				)}
			</div>
		</li>
	);
}

/**
 * Where to buy — one row per store, so the price and the listing sit together.
 * Shop rows come from IsThereAnyDeal. GG.deals adds the lowest official-store
 * and keyshop prices, with the historical low under each. A regional Steam
 * price is added only when neither feed has a Steam row.
 */
export function GameWhereToBuy({
	offers,
	needsStoreRegion,
	coverUrl,
}: {
	offers: GameStoreOffer[];
	needsStoreRegion: boolean;
	/** Game cover, shown in each coupon's photo tile. */
	coverUrl: string | null;
}) {
	const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);
	const hasItad = offers.some((offer) => {
		if (offer.source === "itad") return true;
		const href = listingHref(offer.href);
		return href != null && new URL(href).hostname === "itad.link";
	});
	const hasGgDeals = offers.some((offer) => offer.source === "ggdeals");
	const steamUnpriced =
		needsStoreRegion &&
		!offers.some(
			(offer) => offer.storeName.toLowerCase() === "steam" && offer.priceText,
		);

	const bestId = soleCheapestOfferId(offers);

	if (offers.length === 0) {
		return (
			<MovieDetailBodySection title="Where to buy">
				<div className="mx-auto flex w-full max-w-md flex-col items-center gap-2 rounded-3xl bg-background px-6 py-10 text-center">
					<p className="font-semibold text-base text-foreground">
						No store lists this yet
					</p>
					<p className="text-balance text-muted-foreground text-sm leading-relaxed">
						{steamUnpriced
							? "Set your game store region to see the Steam price."
							: "Prices show up here once a store starts selling it."}
					</p>
					{steamUnpriced ? (
						<Link
							href={GAME_STORE_REGION_SETTINGS_HREF}
							className={cn(
								STORE_ROW_PILL_CLASS,
								STORE_ROW_FOCUS_CLASS,
								"mt-3 bg-card text-foreground [@media(hover:hover)]:hover:opacity-80",
							)}
						>
							Set game store region
						</Link>
					) : null}
				</div>
			</MovieDetailBodySection>
		);
	}

	return (
		<MovieDetailBodySection title="Where to buy">
			<div className="mx-auto flex w-full min-w-0 max-w-2xl flex-col gap-6">
				<ul className="flex flex-col gap-2">
					{offers.map((offer) => (
						<GameStoreRow
							key={offer.id}
							offer={offer}
							isBest={offer.id === bestId}
							coverUrl={coverUrl}
							priceMissing={
								!offer.priceText &&
								offer.storeName.toLowerCase() === "steam" &&
								steamUnpriced
							}
							copied={
								offer.couponCode != null && copiedCoupon === offer.couponCode
							}
							onCopyCoupon={(code) => {
								navigator.clipboard.writeText(code).then(
									() => setCopiedCoupon(code),
									() => toast.error("Couldn't copy the code. Try again."),
								);
							}}
						/>
					))}
				</ul>
				{hasItad || hasGgDeals ? (
					<p className="text-center text-[11px] text-muted-foreground/80 leading-relaxed">
						Prices from{" "}
						{hasItad ? (
							<a
								href="https://isthereanydeal.com"
								target="_blank"
								rel="noopener noreferrer"
								className="underline decoration-muted-foreground/40 underline-offset-2"
							>
								IsThereAnyDeal
							</a>
						) : null}
						{hasItad && hasGgDeals ? " and " : null}
						{hasGgDeals ? (
							<a
								href="https://gg.deals/"
								target="_blank"
								rel="noopener noreferrer"
								className="underline decoration-muted-foreground/40 underline-offset-2"
							>
								GG.deals
							</a>
						) : null}
						.
					</p>
				) : null}
			</div>
		</MovieDetailBodySection>
	);
}
