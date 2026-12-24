"use client";

import { cn } from "@still/ui/lib/utils";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";

import {
	LANDING_BODY_CLASS,
	LANDING_FOCUS_CLASS,
	LANDING_HEADING_CLASS,
	LANDING_PANEL_CLASS,
} from "@/app/_marketing/landing-section";
import {
	LANDING_MAIN_PILL_CLASS,
	LANDING_QUIET_PILL_CLASS,
} from "@/app/_marketing/landing-sign-up-link";
import { api } from "@/lib/api";
import { errorCopy } from "@/lib/error-copy";
import { matchingItems, type RoadmapItem } from "@/lib/roadmap";

import { useRoadmapActions } from "./roadmap-context";
import { RoadmapVoteButton } from "./roadmap-vote-button";

const TITLE_MIN = 4;
const TITLE_MAX = 80;
const DETAILS_MAX = 600;
const COUNT_FROM = 0.8;
const SEND_FAILED = "Couldn't send your suggestion. Try again.";

const FIELD_CLASS = cn(
	"w-full rounded-2xl bg-card px-4 py-3 text-base text-foreground placeholder:text-foreground/55",
	LANDING_FOCUS_CLASS,
);

async function sendSuggestion(title: string, details: string): Promise<void> {
	const { error } = await api.api.roadmap.suggestions.post({
		title,
		details: details || null,
	});
	if (!error) return;
	throw new Error(typeof error.value === "string" ? error.value : SEND_FAILED);
}

/** Where people suggest a feature. Nothing here is public until staff add it. */
export function RoadmapSuggest({
	items,
	shouldFocus,
	onGuest,
}: {
	items: readonly RoadmapItem[];
	/** Someone just came back from signing in to suggest something. */
	shouldFocus: boolean;
	onGuest: () => void;
}) {
	const { votes } = useRoadmapActions();
	const section = useRef<HTMLElement>(null);
	const canFocus = shouldFocus && votes.isSignedIn;

	useEffect(() => {
		if (!canFocus) return;
		section.current?.scrollIntoView({ block: "center" });
		section.current?.querySelector("input")?.focus({ preventScroll: true });
	}, [canFocus]);

	return (
		<section
			ref={section}
			id="suggest"
			aria-labelledby="roadmap-suggest-heading"
			className={cn(
				LANDING_PANEL_CLASS,
				"grid scroll-mt-28 gap-8 bg-background p-6 sm:p-10 lg:grid-cols-2 lg:gap-16 lg:p-14",
			)}
		>
			<div>
				<h2 id="roadmap-suggest-heading" className={LANDING_HEADING_CLASS}>
					Something missing?
				</h2>
				<p className={LANDING_BODY_CLASS}>
					Tell us what you'd like. We read every suggestion and answer in your
					Sense notifications.
				</p>
			</div>
			{votes.isSignedIn || votes.isSessionPending ? (
				<SuggestForm items={items} />
			) : (
				<div className="self-end lg:justify-self-end">
					<button
						type="button"
						onClick={onGuest}
						className={cn(LANDING_MAIN_PILL_CLASS, "cursor-pointer")}
					>
						Suggest a feature
					</button>
				</div>
			)}
		</section>
	);
}

type FormStatus = "idle" | "sending" | "sent";

function SuggestForm({ items }: { items: readonly RoadmapItem[] }) {
	const id = useId();
	const [title, setTitle] = useState("");
	const [details, setDetails] = useState("");
	const [status, setStatus] = useState<FormStatus>("idle");
	const [problem, setProblem] = useState<string | null>(null);
	const titleRef = useRef<HTMLInputElement>(null);
	const isTooShort = title.trim().length < TITLE_MIN;

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		if (status === "sending") return;
		if (isTooShort) {
			setProblem(`Give it a title of at least ${TITLE_MIN} characters.`);
			titleRef.current?.focus();
			return;
		}
		setProblem(null);
		setStatus("sending");
		try {
			await sendSuggestion(title, details);
			setTitle("");
			setDetails("");
			setStatus("sent");
		} catch (error) {
			setProblem(errorCopy(error, SEND_FAILED));
			setStatus("idle");
		}
	};

	if (status === "sent") {
		return (
			<div role="status" className="self-center">
				<p className="font-semibold text-2xl text-foreground tracking-tight">
					Thanks, we have it.
				</p>
				<p className="mt-2 max-w-[40ch] text-base text-foreground/75">
					You'll get a notification once we've read it.
				</p>
				<button
					type="button"
					onClick={() => setStatus("idle")}
					className={cn(LANDING_QUIET_PILL_CLASS, "mt-6 cursor-pointer")}
				>
					Suggest something else
				</button>
			</div>
		);
	}

	return (
		<form onSubmit={submit} noValidate className="grid gap-5">
			<div>
				<label
					htmlFor={`${id}-title`}
					className="mb-2 block font-medium text-base text-foreground"
				>
					Your idea
				</label>
				<input
					ref={titleRef}
					id={`${id}-title`}
					value={title}
					maxLength={TITLE_MAX}
					autoComplete="off"
					aria-invalid={problem !== null && isTooShort}
					aria-describedby={problem ? `${id}-problem` : undefined}
					onChange={(event) => {
						setTitle(event.target.value);
						setProblem(null);
					}}
					className={cn(FIELD_CLASS, "h-12 py-0")}
				/>
			</div>
			<Matches items={matchingItems(items, title)} />
			<div>
				<div className="mb-2 flex items-baseline justify-between gap-4">
					<label
						htmlFor={`${id}-details`}
						className="font-medium text-base text-foreground"
					>
						Why it would help{" "}
						<span className="font-normal text-foreground/65">(optional)</span>
					</label>
					{details.length > DETAILS_MAX * COUNT_FROM ? (
						<span className="text-foreground/65 text-sm tabular-nums">
							{DETAILS_MAX - details.length} left
						</span>
					) : null}
				</div>
				<textarea
					id={`${id}-details`}
					value={details}
					maxLength={DETAILS_MAX}
					rows={4}
					onChange={(event) => setDetails(event.target.value)}
					className={cn(FIELD_CLASS, "block resize-none")}
				/>
			</div>
			<div className="flex flex-wrap items-center gap-x-5 gap-y-3">
				<button
					type="submit"
					aria-disabled={status === "sending"}
					className={cn(LANDING_MAIN_PILL_CLASS, "min-w-44 cursor-pointer")}
				>
					{status === "sending" ? "Sending…" : "Send suggestion"}
				</button>
				<p
					id={`${id}-problem`}
					role="alert"
					className="min-w-0 flex-1 basis-48 font-medium text-[#ffb4a8] text-base"
				>
					{problem}
				</p>
			</div>
		</form>
	);
}

/** Votes on what is already planned count for more than a second copy of it. */
function Matches({ items }: { items: readonly RoadmapItem[] }) {
	const { votes, vote, open } = useRoadmapActions();
	return (
		<div aria-live="polite" className="empty:hidden">
			{items.length > 0 ? (
				<>
					<p className="text-base text-foreground/75">
						Already on the roadmap. Is it one of these?
					</p>
					<ul className="mt-2 grid gap-1">
						{items.map((item) => (
							<li
								key={item.id}
								className="flex items-center justify-between gap-4"
							>
								<button
									type="button"
									onClick={() => open(item)}
									className={cn(
										"min-h-11 min-w-0 flex-1 cursor-pointer rounded-xl text-left font-medium text-base text-foreground [@media(hover:hover)]:hover:text-foreground/75",
										LANDING_FOCUS_CLASS,
									)}
								>
									{item.title}
								</button>
								<RoadmapVoteButton
									item={item}
									count={votes.count(item)}
									isVoted={votes.isVoted(item)}
									onToggle={() => vote(item)}
								/>
							</li>
						))}
					</ul>
				</>
			) : null}
		</div>
	);
}
