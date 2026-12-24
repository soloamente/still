"use client";

import { cn } from "@still/ui/lib/utils";
import { motion } from "motion/react";
import { useState } from "react";
import { OnboardingStepHeading } from "@/components/onboarding/flow/onboarding-step-heading";
import { OnboardingPrimaryButton } from "@/components/onboarding/onboarding-form-controls";
import { PatronPortraitWithAura } from "@/components/profile/patron-portrait-with-aura";
import { errorCopy } from "@/lib/error-copy";
import type {
	OnboardingActions,
	OnboardingPerson,
} from "@/lib/onboarding-actions";
import { toast } from "@/lib/toast";

function sharedLine(person: OnboardingPerson): string {
	const count = person.sharedWatches;
	const titles = `${count} ${count === 1 ? "title" : "titles"} in common`;
	return person.sharedGenrePhrase
		? `${titles}, into ${person.sharedGenrePhrase}`
		: titles;
}

export function PeopleStep({
	people,
	setFollowing,
	onContinue,
}: {
	people: readonly OnboardingPerson[];
	setFollowing: OnboardingActions["setFollowing"];
	onContinue: () => void;
}) {
	return (
		<div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6">
			<OnboardingStepHeading title="People with your taste">
				They like a lot of what you like.
			</OnboardingStepHeading>
			<ul className="flex flex-col gap-2">
				{people.map((person, index) => (
					<motion.li
						animate={{ opacity: 1, y: 0 }}
						className="flex items-center gap-4 rounded-[1.75rem] bg-card p-4"
						initial={{ opacity: 0, y: 12 }}
						key={person.userId}
						transition={{ delay: index * 0.05, duration: 0.3, ease: "easeOut" }}
					>
						<PatronPortraitWithAura
							avatarUrl={person.image}
							className="size-14 rounded-full"
							handle={person.handle}
							height={56}
							name={person.displayName ?? person.handle}
							showOnlineStatus={false}
							width={56}
						/>
						<div className="min-w-0 flex-1">
							<p className="truncate font-semibold text-foreground">
								{person.displayName ?? person.handle}
							</p>
							<p className="line-clamp-2 text-muted-foreground text-sm">
								<span className="font-medium text-foreground tabular-nums">
									{person.compatibilityPercent}% match
								</span>
								, {sharedLine(person)}
							</p>
						</div>
						<FollowButton person={person} setFollowing={setFollowing} />
					</motion.li>
				))}
			</ul>
			<OnboardingPrimaryButton className="w-full" onClick={onContinue}>
				Continue
			</OnboardingPrimaryButton>
		</div>
	);
}

function FollowButton({
	person,
	setFollowing,
}: {
	person: OnboardingPerson;
	setFollowing: OnboardingActions["setFollowing"];
}) {
	const [isFollowing, setIsFollowing] = useState(false);
	const [isBusy, setIsBusy] = useState(false);

	async function toggle() {
		const next = !isFollowing;
		setIsBusy(true);
		setIsFollowing(next);
		try {
			await setFollowing(person.userId, next);
		} catch (error) {
			setIsFollowing(!next);
			toast.error(errorCopy(error, "Couldn't follow. Try again."));
		} finally {
			setIsBusy(false);
		}
	}

	return (
		<button
			aria-label={`Follow ${person.displayName ?? person.handle}`}
			aria-pressed={isFollowing}
			className={cn(
				"h-10 min-w-24 shrink-0 cursor-pointer rounded-full px-4 font-medium text-sm transition-[background-color,color,transform] duration-200 active:scale-95",
				isFollowing
					? "bg-background text-foreground"
					: "bg-foreground text-background",
			)}
			disabled={isBusy}
			onClick={() => void toggle()}
			type="button"
		>
			{isFollowing ? "Following" : "Follow"}
		</button>
	);
}
