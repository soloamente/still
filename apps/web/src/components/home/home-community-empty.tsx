"use client";

import { Button, buttonVariants } from "@still/ui/components/button";
import Link from "next/link";

import { useHomeCommunityLobbyParams } from "@/components/home/home-community-lobby-params-context";
import { HOME_COMMUNITY_LOBBY_EMPTY_CENTER_CLASSNAME } from "@/lib/home-community-lobby-layout";

type EmptyAction = { href: string; label: string };

/**
 * A Community tab with nothing to show. Inside a short period the first way out
 * is a longer one, since the same tab usually has something there.
 */
export function HomeCommunityEmpty({
	title,
	description,
	action,
	onRetry,
}: {
	title: string;
	description: string;
	action?: EmptyAction;
	/** Set when loading failed: trying again replaces every other way out. */
	onRetry?: () => void;
}) {
	const { period, selectPeriod } = useHomeCommunityLobbyParams();
	const canWiden = period !== "all" && !onRetry;

	return (
		<div
			className={HOME_COMMUNITY_LOBBY_EMPTY_CENTER_CLASSNAME}
			role={onRetry ? "alert" : "status"}
		>
			<div className="flex w-full max-w-md flex-col items-center gap-6 text-center">
				<div className="flex flex-col gap-2">
					<p className="text-balance font-semibold text-2xl text-foreground leading-tight tracking-tight">
						{title}
					</p>
					<p className="text-pretty text-base text-muted-foreground leading-relaxed">
						{description}
					</p>
				</div>
				<div className="flex flex-wrap items-center justify-center gap-2">
					{onRetry ? (
						<Button type="button" size="pill" onClick={onRetry}>
							Try again
						</Button>
					) : null}
					{canWiden ? (
						<Button
							type="button"
							size="pill"
							onClick={() => selectPeriod("all")}
						>
							See all time
						</Button>
					) : null}
					{action && !onRetry ? (
						<Link
							href={action.href}
							className={buttonVariants({
								variant: canWiden ? "secondary" : "default",
								size: "pill",
							})}
						>
							{action.label}
						</Link>
					) : null}
				</div>
			</div>
		</div>
	);
}
