"use client";

import { cn } from "@still/ui/lib/utils";
import { type MouseEvent, useState } from "react";

import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { toast } from "@/lib/toast";

type MemberFollowButtonProps = {
	userId: string;
	name: string;
	isFollowing: boolean;
	/** Runs on every change, including the step back when a request fails. */
	onChange: (isFollowing: boolean) => void;
	/** A signed-out visitor pressed Follow. */
	onSignInNeeded: () => void;
};

/** Follow from a member's card. Changes at once and steps back if saving fails. */
export function MemberFollowButton({
	userId,
	name,
	isFollowing,
	onChange,
	onSignInNeeded,
}: MemberFollowButtonProps) {
	const { data: session } = authClient.useSession();
	const [isSaving, setIsSaving] = useState(false);

	if (session?.user.id === userId) return null;

	async function save(next: boolean) {
		setIsSaving(true);
		onChange(next);
		try {
			const follow = api.api.follows({ userId });
			const { error } = next ? await follow.post() : await follow.delete();
			if (error) throw error;
		} catch (error) {
			console.error("[member-card] could not save follow", error);
			onChange(!next);
			toast.failed(next ? "Couldn't follow" : "Couldn't unfollow", () =>
				save(next),
			);
		} finally {
			setIsSaving(false);
		}
	}

	function handleClick(event: MouseEvent) {
		// The card around this button opens the profile.
		event.preventDefault();
		event.stopPropagation();
		if (!session) {
			onSignInNeeded();
			return;
		}
		if (!isSaving) void save(!isFollowing);
	}

	const label = isFollowing ? "Following" : "Follow";
	return (
		<button
			type="button"
			aria-label={`${label} ${name}`}
			// A mouse press must not take focus, or the card stays open after the pointer leaves.
			onMouseDown={(event) => event.preventDefault()}
			onClick={handleClick}
			className={cn(
				"h-9 min-w-24 shrink-0 cursor-pointer rounded-full px-4 font-medium text-sm transition-[background-color,color,scale] duration-150 active:scale-96 motion-reduce:active:scale-100",
				"outline-none focus-visible:outline-2 focus-visible:outline-foreground focus-visible:outline-offset-2",
				isFollowing
					? "bg-foreground/12 text-foreground [@media(hover:hover)]:hover:bg-foreground/18"
					: "bg-foreground text-background [@media(hover:hover)]:hover:bg-foreground/88",
			)}
		>
			{label}
		</button>
	);
}
