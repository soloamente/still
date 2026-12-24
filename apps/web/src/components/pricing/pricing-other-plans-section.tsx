"use client";

import IconPeople from "@still/ui/icons/people";
import IconTicket from "@still/ui/icons/ticket";
import { cn } from "@still/ui/lib/utils";
import { type ReactNode, useCallback, useEffect, useId, useState } from "react";

import { openInviteEarnDialog } from "@/components/referrals/invite-earn-dialog-root";
import { captureReferralClient } from "@/lib/capture-referral-client";
import {
	fetchReferralRefereeStatusClient,
	type ReferralRefereeStatus,
} from "@/lib/fetch-referral-referee-status-client";
import { clearReferralCookie, readReferralCookie } from "@/lib/referral-cookie";
import { toast } from "@/lib/toast";

type PricingOtherPlansSectionProps = {
	isSignedIn: boolean;
};

const OTHER_PLANS_SHELL_CLASS = "pt-24 sm:pt-40";
const OTHER_PLANS_GRID_CLASS = "grid gap-3 md:grid-cols-2 lg:gap-4";
const OTHER_PLANS_TILE_CLASS =
	"flex min-w-0 flex-col items-start gap-3 rounded-[2rem] bg-background p-6 sm:rounded-[2.25rem] sm:p-8";
const OTHER_PLANS_TITLE_CLASS =
	"text-balance font-semibold text-2xl text-foreground tracking-tight";
const OTHER_PLANS_BODY_CLASS =
	"max-w-[48ch] text-pretty text-base text-foreground/75";
const OTHER_PLANS_PILL_CLASS = cn(
	"mt-2 inline-flex h-12 cursor-pointer select-none items-center justify-center rounded-full bg-foreground/12 px-6 outline-none",
	"font-medium text-base text-foreground focus-visible:ring-2 focus-visible:ring-white",
	"[@media(hover:hover)]:hover:bg-foreground/18",
	"disabled:cursor-not-allowed disabled:opacity-50",
);

const FRIEND_INVITE_TITLE = "Have a friend's invite code?";

function OtherPlanIcon({ children }: { children: ReactNode }) {
	return (
		<span className="text-foreground" aria-hidden>
			{children}
		</span>
	);
}

function PricingReferralApplyForm({
	inputId,
	referralCode,
	applyLoading,
	onCodeChange,
	onSubmit,
}: {
	inputId: string;
	referralCode: string;
	applyLoading: boolean;
	onCodeChange: (value: string) => void;
	onSubmit: () => void;
}) {
	return (
		<form
			className="flex w-full max-w-md flex-wrap items-end gap-x-2"
			onSubmit={(event) => {
				event.preventDefault();
				onSubmit();
			}}
		>
			<label htmlFor={inputId} className="sr-only">
				Friend invite code
			</label>
			<input
				id={inputId}
				type="text"
				autoComplete="off"
				spellCheck={false}
				placeholder="Invite code"
				value={referralCode}
				onChange={(event) => onCodeChange(event.target.value)}
				className={cn(
					"h-12 min-w-0 flex-1 rounded-full bg-card px-5 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-white",
					"placeholder:text-foreground/65",
				)}
			/>
			<button
				type="submit"
				disabled={applyLoading}
				className={cn(OTHER_PLANS_PILL_CLASS, "min-w-36")}
			>
				{applyLoading ? "Applying…" : "Apply code"}
			</button>
		</form>
	);
}

/** Secondary promos below tier cards — friend invite + Invite & earn. */
export function PricingOtherPlansSection({
	isSignedIn,
}: PricingOtherPlansSectionProps) {
	const inputId = useId();
	const [status, setStatus] = useState<ReferralRefereeStatus | null>(null);
	const [statusLoading, setStatusLoading] = useState(isSignedIn);
	const [referralCode, setReferralCode] = useState("");
	const [applyLoading, setApplyLoading] = useState(false);
	const [applyFormOpen, setApplyFormOpen] = useState(false);

	const refreshStatus = useCallback(async () => {
		if (!isSignedIn) {
			setStatus(null);
			setStatusLoading(false);
			return;
		}

		setStatusLoading(true);
		try {
			const next = await fetchReferralRefereeStatusClient();
			setStatus(next);
		} catch {
			setStatus(null);
		} finally {
			setStatusLoading(false);
		}
	}, [isSignedIn]);

	useEffect(() => {
		void refreshStatus();
	}, [refreshStatus]);

	// Prefill from the 30-day referral cookie when Invite & earn shipped after sign-up.
	useEffect(() => {
		if (!isSignedIn || statusLoading) return;
		if (!status?.canApplyReferralCode) return;

		const cookieCode = readReferralCookie();
		if (cookieCode) {
			setReferralCode(cookieCode);
			setApplyFormOpen(true);
		}
	}, [isSignedIn, status?.canApplyReferralCode, statusLoading]);

	const handleApplyReferral = useCallback(async () => {
		const trimmed = referralCode.trim();
		if (!trimmed || applyLoading) return;

		setApplyLoading(true);
		try {
			const result = await captureReferralClient(trimmed);
			if (!result.ok) {
				toast.error(result.message);
				return;
			}

			clearReferralCookie();
			setApplyFormOpen(false);
			toast.success("Invite applied. You get 10% off at checkout.");
			await refreshStatus();
		} finally {
			setApplyLoading(false);
		}
	}, [applyLoading, referralCode, refreshStatus]);

	if (!isSignedIn) return null;

	const showApplyForm =
		applyFormOpen &&
		(status?.canApplyReferralCode ||
			(!statusLoading &&
				!status?.referralDiscountEligible &&
				!status?.referralDiscountRedeemed));

	return (
		<div className={OTHER_PLANS_SHELL_CLASS}>
			<section aria-label="Invites">
				<div className={OTHER_PLANS_GRID_CLASS}>
					<article className={OTHER_PLANS_TILE_CLASS}>
						<OtherPlanIcon>
							<IconTicket size="24px" aria-hidden />
						</OtherPlanIcon>
						<h3 className={OTHER_PLANS_TITLE_CLASS}>{FRIEND_INVITE_TITLE}</h3>

						{statusLoading ? (
							<p className={OTHER_PLANS_BODY_CLASS}>
								Apply it for <span className="whitespace-nowrap">10% off</span>{" "}
								your first Attuned or Immersed payment.
							</p>
						) : status?.canApplyReferralCode ? (
							<>
								<p className={OTHER_PLANS_BODY_CLASS}>
									Apply it for{" "}
									<span className="whitespace-nowrap">10% off</span> your first
									Attuned or Immersed payment.
								</p>
								{showApplyForm ? (
									<PricingReferralApplyForm
										inputId={inputId}
										referralCode={referralCode}
										applyLoading={applyLoading}
										onCodeChange={setReferralCode}
										onSubmit={() => {
											void handleApplyReferral();
										}}
									/>
								) : (
									<button
										type="button"
										onClick={() => setApplyFormOpen(true)}
										className={OTHER_PLANS_PILL_CLASS}
									>
										Apply invite code
									</button>
								)}
							</>
						) : status?.referralDiscountEligible ? (
							<p className={OTHER_PLANS_BODY_CLASS}>
								Your friend's invite is applied. You get{" "}
								<span className="whitespace-nowrap">10% off</span> Attuned or
								Immersed at checkout.
							</p>
						) : status?.referralDiscountRedeemed ? (
							<p className={OTHER_PLANS_BODY_CLASS}>
								You&apos;ve already used the discount from a friend's invite.
							</p>
						) : (
							<>
								<p className={OTHER_PLANS_BODY_CLASS}>
									Apply it for{" "}
									<span className="whitespace-nowrap">10% off</span> your first
									Attuned or Immersed payment.
								</p>
								{showApplyForm ? (
									<PricingReferralApplyForm
										inputId={inputId}
										referralCode={referralCode}
										applyLoading={applyLoading}
										onCodeChange={setReferralCode}
										onSubmit={() => {
											void handleApplyReferral();
										}}
									/>
								) : (
									<button
										type="button"
										onClick={() => setApplyFormOpen(true)}
										className={OTHER_PLANS_PILL_CLASS}
									>
										Apply invite code
									</button>
								)}
							</>
						)}
					</article>

					<article className={OTHER_PLANS_TILE_CLASS}>
						<OtherPlanIcon>
							<IconPeople size="24px" aria-hidden />
						</OtherPlanIcon>
						<h3 className={OTHER_PLANS_TITLE_CLASS}>Invite &amp; earn</h3>
						<p className={OTHER_PLANS_BODY_CLASS}>
							Friends get <span className="whitespace-nowrap">10% off</span>{" "}
							their first Attuned or Immersed payment, and you earn rewards as
							they join.
						</p>
						<button
							type="button"
							onClick={openInviteEarnDialog}
							className={OTHER_PLANS_PILL_CLASS}
						>
							Invite friends
						</button>
					</article>
				</div>
			</section>
		</div>
	);
}
