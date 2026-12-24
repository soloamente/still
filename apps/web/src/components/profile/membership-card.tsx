"use client";

import type { PlanTierId } from "@still/plans";
import { cn } from "@still/ui/lib/utils";
import { motion } from "motion/react";
import { type CSSProperties, Fragment, type Ref, useMemo, useRef } from "react";

import { useMembershipCardSurface } from "@/hooks/use-membership-card-surface";
import { APP_NAME } from "@/lib/app-brand";
import {
	MEMBERSHIP_STOCKS,
	membershipPatternSeed,
	membershipStockId,
} from "@/lib/membership-card/stock";
import { parseStaffRole, roleLabel } from "@/lib/staff-role-labels";
import {
	SUBSCRIPTION_TIER_LABELS,
	type SubscriptionBillingStatus,
	subscriptionStatusBadgeCopy,
} from "@/lib/subscription-identity-card";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { useSoftwareGpuRendering } from "@/lib/use-software-gpu-rendering";

/** Where each layer of the card's edge sits, front to back. */
const EDGE_DEPTHS_PX = [1, 0, -1] as const;
const FACE_DEPTH_PX = 1.5;

const ROUNDED_CLASS = "rounded-[max(12px,4.3cqw)]";
const FACE_CLASS = cn(
	"backface-hidden absolute inset-0 overflow-hidden",
	ROUNDED_CLASS,
);
/** Type scales with the card and stops shrinking while it is still readable. */
const FACE_CONTENT_CLASS =
	"absolute inset-0 flex flex-col justify-between p-[6.5cqw]";
const LEAD_CLASS =
	"text-[length:max(14px,4.4cqw)] font-semibold leading-tight tracking-tight";
const DETAIL_CLASS = "text-[length:max(11px,3cqw)] font-medium leading-[1.4]";
const NAME_CLASS =
	"text-[length:max(17px,5.6cqw)] font-semibold leading-[1.15] tracking-tight";
/** The foil without a drawn surface: on the back, and before the front is drawn. */
const FOIL_CLASS =
	"bg-[linear-gradient(170deg,var(--card-foil-low),var(--card-ink)_45%,var(--card-foil-low))] bg-clip-text text-transparent";

export interface MembershipCardProps {
	id: string;
	handle: string;
	name: string;
	tier: PlanTierId;
	staffRole: string | null;
	/** "May 2026", or null while the account is loading. */
	memberSince: string | null;
	/** Billing side up. */
	flipped?: boolean;
	/** What the back says. Without it the card has no back to turn to. */
	billing?: MembershipBilling;
}

export interface MembershipBilling {
	status: SubscriptionBillingStatus;
	intervalLabel: string | null;
	planOverride: PlanTierId | null;
	paidTier: PlanTierId;
	canManage: boolean;
	portalLoading: boolean;
	onManage: () => void;
	manageButtonRef: Ref<HTMLButtonElement>;
}

/**
 * The membership card: printed stock with the plan's own pattern pressed in, and
 * everything written on it in foil. It tilts to the pointer. Billing is on the back.
 */
export function MembershipCard({
	id,
	handle,
	name,
	tier,
	staffRole,
	memberSince,
	flipped = false,
	billing,
}: MembershipCardProps) {
	const reduceMotion = usePrefersReducedMotion();
	const softwareGpu = useSoftwareGpuRendering();
	const hostRef = useRef<HTMLDivElement>(null);
	const bodyRef = useRef<HTMLDivElement>(null);
	const surfaceRef = useRef<HTMLDivElement>(null);
	const markRef = useRef<HTMLSpanElement>(null);
	const faceRef = useRef<HTMLDivElement>(null);

	const stock = MEMBERSHIP_STOCKS[membershipStockId(tier, staffRole)];
	const seed = useMemo(() => membershipPatternSeed(handle), [handle]);
	const tierLabel = SUBSCRIPTION_TIER_LABELS[tier];
	const issuer = parseStaffRole(staffRole)
		? roleLabel(staffRole ?? "")
		: "Membership";
	useMembershipCardSurface({
		hostRef,
		bodyRef,
		surfaceRef,
		markRef,
		faceRef,
		printed: [issuer, tierLabel, name, handle, memberSince].join("\n"),
		stock,
		seed,
		moves: !reduceMotion && !softwareGpu,
	});

	const print: CSSProperties = {
		backgroundImage: `linear-gradient(125deg, ${stock.from} 10%, ${stock.to})`,
	};

	return (
		<div
			ref={hostRef}
			className="@container relative aspect-[1.75] w-full max-w-[26.25rem] touch-pan-y select-none max-[359px]:aspect-[1.586]"
			style={
				{
					perspective: "1400px",
					color: stock.ink,
					"--card-ink": stock.ink,
					"--card-foil-low": `color-mix(in srgb, ${stock.foil}, ${stock.ink} 55%)`,
				} as CSSProperties
			}
		>
			<div ref={bodyRef} className="transform-3d absolute inset-0">
				<motion.div
					id={id}
					role="group"
					aria-label={
						flipped
							? `${APP_NAME} billing, ${tierLabel}`
							: `${APP_NAME} membership card, ${tierLabel}`
					}
					className="transform-3d absolute inset-0"
					initial={false}
					// As one transform, the browser turns the card off the main thread, so
					// the render and focus move that start the turn can't make it stutter.
					animate={{ transform: `rotateY(${flipped ? 180 : 0}deg)` }}
					transition={
						reduceMotion
							? { duration: 0 }
							: { type: "spring", stiffness: 170, damping: 24 }
					}
				>
					{EDGE_DEPTHS_PX.map((depth) => (
						<div
							key={depth}
							aria-hidden
							className={cn("absolute inset-0", ROUNDED_CLASS)}
							style={{
								backgroundColor: stock.edge,
								transform: `translateZ(${depth}px)`,
							}}
						/>
					))}

					<div
						className={FACE_CLASS}
						style={{ ...print, transform: `translateZ(${FACE_DEPTH_PX}px)` }}
						inert={flipped}
					>
						<div
							ref={surfaceRef}
							aria-hidden
							className={cn("peer absolute inset-0", ROUNDED_CLASS)}
						/>
						<IdentityFace
							faceRef={faceRef}
							markRef={markRef}
							foil={stock.foil}
							issuer={issuer}
							tierLabel={tierLabel}
							handle={handle}
							name={name}
							memberSince={memberSince}
						/>
					</div>

					{billing ? (
						<div
							className={FACE_CLASS}
							style={{
								...print,
								transform: `rotateY(180deg) translateZ(${FACE_DEPTH_PX}px)`,
							}}
							inert={!flipped}
						>
							<BillingFace {...billing} />
						</div>
					) : null}
				</motion.div>
			</div>
		</div>
	);
}

function IdentityFace({
	faceRef,
	markRef,
	foil,
	issuer,
	tierLabel,
	handle,
	name,
	memberSince,
}: {
	faceRef: Ref<HTMLDivElement>;
	markRef: Ref<HTMLSpanElement>;
	foil: string;
	issuer: string;
	tierLabel: string;
	handle: string;
	name: string;
	memberSince: string | null;
}) {
	return (
		<div
			ref={faceRef}
			className={cn(
				FACE_CONTENT_CLASS,
				// The drawn surface has its own foil copies, in the same places.
				"peer-data-drawn:[&_[data-foil]]:opacity-0 peer-data-drawn:[&_[data-mark]]:opacity-0",
			)}
		>
			<div className="flex items-start justify-between gap-[4cqw]">
				<div className="flex min-w-0 items-center gap-[max(8px,3cqw)]">
					<span
						ref={markRef}
						data-mark
						aria-hidden
						className="grid size-[max(28px,9cqw)] shrink-0 place-items-center font-semibold text-[length:max(34px,11cqw)] leading-none"
						style={{ color: foil }}
					>
						{APP_NAME.charAt(0)}
					</span>
					<div className="min-w-0">
						<FoilText className={LEAD_CLASS} words={[APP_NAME]} />
						<FoilText className={DETAIL_CLASS} words={[issuer]} />
					</div>
				</div>
				<FoilText className={cn(LEAD_CLASS, "shrink-0")} words={[tierLabel]} />
			</div>

			<div className="flex items-end justify-between gap-[4cqw]">
				<div className="min-w-0">
					<FoilText
						className={cn(NAME_CLASS, "line-clamp-2 text-balance")}
						words={name.split(/\s+/).filter(Boolean)}
						maxLines={2}
					/>
					<FoilText
						className={cn(DETAIL_CLASS, "mt-[0.8cqw]")}
						words={[`@${handle}`]}
					/>
				</div>
				{memberSince ? (
					<div className="shrink-0 text-right">
						<FoilText className={DETAIL_CLASS} words={["Member since"]} />
						<FoilText className={DETAIL_CLASS} words={[memberSince]} />
					</div>
				) : null}
			</div>
		</div>
	);
}

/** Type the surface can copy in foil: it reads where each word landed. */
function FoilText({
	words,
	maxLines = 1,
	className,
}: {
	words: string[];
	maxLines?: number;
	className: string;
}) {
	return (
		<p data-foil={maxLines} className={cn(className, FOIL_CLASS)}>
			{words.map((word, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: words can repeat and never move
				<Fragment key={index}>
					{index > 0 ? " " : null}
					<span className="inline-block max-w-full truncate align-top">
						{word}
					</span>
				</Fragment>
			))}
		</p>
	);
}

function BillingFace({
	status,
	intervalLabel,
	planOverride,
	paidTier,
	canManage,
	portalLoading,
	onManage,
	manageButtonRef,
}: MembershipBilling) {
	return (
		<div className={FACE_CONTENT_CLASS}>
			<div className="flex items-start justify-between gap-[4cqw]">
				<p className={cn(LEAD_CLASS, FOIL_CLASS)}>
					{intervalLabel ?? "Billing"}
				</p>
				<p className={cn(LEAD_CLASS, FOIL_CLASS)}>
					{subscriptionStatusBadgeCopy(status).label}
				</p>
			</div>

			<div className="flex flex-col gap-[max(8px,3cqw)]">
				{planOverride ? (
					<p className={cn(DETAIL_CLASS, FOIL_CLASS, "text-pretty")}>
						Complimentary {SUBSCRIPTION_TIER_LABELS[planOverride]} from the{" "}
						{APP_NAME} team
						{paidTier !== "still"
							? `, on top of your paid ${SUBSCRIPTION_TIER_LABELS[paidTier]} plan`
							: ""}
						.
					</p>
				) : null}
				{canManage ? (
					<button
						ref={manageButtonRef}
						type="button"
						disabled={portalLoading}
						onClick={onManage}
						className={cn(
							"inline-flex h-11 w-full items-center justify-center rounded-full bg-[color-mix(in_srgb,currentColor_16%,transparent)] px-6 font-medium text-sm",
							"transition-[background-color,scale] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100 [@media(hover:hover)]:hover:bg-[color-mix(in_srgb,currentColor_24%,transparent)]",
							"outline-none focus-visible:ring-2 focus-visible:ring-current disabled:pointer-events-none disabled:opacity-50",
						)}
					>
						<span className={FOIL_CLASS}>
							{portalLoading ? "Opening…" : "Manage subscription"}
						</span>
					</button>
				) : (
					<p className={cn(DETAIL_CLASS, FOIL_CLASS)}>
						No paid subscription to manage.
					</p>
				)}
			</div>
		</div>
	);
}
