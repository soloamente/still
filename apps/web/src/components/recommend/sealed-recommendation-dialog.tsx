"use client";

import { Button } from "@still/ui/components/button";
import { XmarkGlyph18 } from "@still/ui/icons/nucleo-ui/XmarkGlyph18";
import { cn } from "@still/ui/lib/utils";
import {
	Dialog,
	DialogBackdrop,
	DialogContent,
	DialogTitle,
} from "@ui-sdk/react/dialog";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { create } from "zustand";

import {
	ENVELOPE_OPEN_MS,
	envelopePosterUrl,
	SealedEnvelope,
} from "@/components/recommend/sealed-envelope";
import {
	openRecommendation,
	postRecommendationAction,
} from "@/lib/still-api-fetch";
import type { OpenedRecommendation } from "@/lib/title-recommendation";
import { preloadWaxSeal } from "@/lib/wax-seal";

type SealedRecommendation = {
	recommendationId: string;
	fromName: string;
	/** Runs once the server has let the title out. */
	onOpened: () => void;
};

type SealedRecommendationStore = {
	isOpen: boolean;
	sealed: SealedRecommendation | null;
	session: number;
	open: (sealed: SealedRecommendation) => void;
	close: () => void;
};

const useSealedRecommendation = create<SealedRecommendationStore>((set) => ({
	isOpen: false,
	sealed: null,
	session: 0,
	open: (sealed) =>
		set((state) => ({ isOpen: true, sealed, session: state.session + 1 })),
	// `sealed` stays while the dialog fades out.
	close: () => set({ isOpen: false }),
}));

/** Brings the envelope up and breaks its seal. */
export function openSealedRecommendation(sealed: SealedRecommendation): void {
	useSealedRecommendation.getState().open(sealed);
}

/** Long enough to see the seal whole before it cracks. */
const SEALED_FOR_MS = 420;
const POSTER_WAIT_MS = 2500;

const pause = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The poster has to be in the envelope before it comes out. */
async function preloadPoster(path: string | null): Promise<void> {
	const src = envelopePosterUrl(path);
	if (!src) return;
	const image = new Image();
	image.crossOrigin = "anonymous";
	image.src = src;
	await Promise.race([image.decode().catch(() => {}), pause(POSTER_WAIT_MS)]);
}

/** Mounted once in `AppShell`: the inbox closes before the envelope opens. */
export function SealedRecommendationDialogRoot() {
	const { isOpen, sealed, session, close } = useSealedRecommendation();
	if (!sealed) return null;
	return (
		<Dialog onOpenChange={(open) => !open && close()} open={isOpen}>
			<DialogBackdrop className="fixed inset-0 z-[250] bg-absolute-black/82 transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
			<DialogContent
				className={cn(
					"fixed inset-0 z-[251] m-auto flex h-fit max-h-[calc(100svh-2rem)] w-[min(calc(100vw-2rem),26rem)] flex-col items-center overflow-y-auto overflow-x-hidden rounded-[2.25rem] bg-card px-6 pt-12 pb-6 text-foreground outline-none [scrollbar-width:none]",
					"transition-[opacity,scale] duration-200 ease-out data-ending-style:scale-[0.96] data-starting-style:scale-[0.96] data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
				)}
				data-lenis-prevent
			>
				<SealedRecommendationBody
					key={session}
					onClose={close}
					sealed={sealed}
				/>
			</DialogContent>
		</Dialog>
	);
}

type Phase = "sealed" | "opening" | "open" | "failed";

function SealedRecommendationBody({
	sealed,
	onClose,
}: {
	sealed: SealedRecommendation;
	onClose: () => void;
}) {
	const [phase, setPhase] = useState<Phase>("sealed");
	const [opened, setOpened] = useState<OpenedRecommendation | null>(null);
	const [attempt, setAttempt] = useState(0);
	const sealedRef = useRef(sealed);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` runs it again.
	useEffect(() => {
		let isOver = false;
		const { recommendationId, fromName, onOpened } = sealedRef.current;
		async function breakSeal() {
			setPhase("sealed");
			const [result] = await Promise.all([
				openRecommendation(recommendationId),
				preloadWaxSeal(fromName),
				pause(SEALED_FOR_MS),
			]);
			if (result) onOpened();
			if (isOver) return;
			if (!result) return setPhase("failed");
			await preloadPoster(result.posterPath);
			if (isOver) return;
			setOpened(result);
			setPhase("opening");
			await pause(ENVELOPE_OPEN_MS);
			if (!isOver) setPhase("open");
		}
		void breakSeal();
		return () => {
			isOver = true;
		};
	}, [attempt]);

	return (
		<>
			<button
				aria-label="Close"
				className="absolute top-4 right-4 z-10 flex size-10 cursor-pointer items-center justify-center rounded-full bg-background text-foreground outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
				onClick={onClose}
				type="button"
			>
				<XmarkGlyph18 aria-hidden className="size-4" />
			</button>
			<SealedEnvelope
				posterPath={opened?.posterPath ?? null}
				senderName={sealed.fromName}
				state={phase === "opening" || phase === "open" ? "opening" : "sealed"}
			/>
			<div className="mt-4 flex min-h-52 w-full flex-col items-center gap-5 text-center">
				{phase === "open" && opened ? (
					<OpenedDetails
						fromName={sealed.fromName}
						onClose={onClose}
						opened={opened}
						recommendationId={sealed.recommendationId}
					/>
				) : (
					<>
						<DialogTitle className="text-balance font-semibold text-foreground text-xl tracking-tight">
							{phase === "failed"
								? "Couldn't open it"
								: `Sealed by ${sealed.fromName}`}
						</DialogTitle>
						{phase === "failed" ? (
							<>
								<p className="text-muted-foreground" role="status">
									It's still sealed. Try again.
								</p>
								<Button
									className="min-w-36"
									onClick={() => setAttempt((n) => n + 1)}
									size="pill"
									type="button"
								>
									Try again
								</Button>
							</>
						) : null}
					</>
				)}
			</div>
		</>
	);
}

function OpenedDetails({
	opened,
	recommendationId,
	fromName,
	onClose,
}: {
	opened: OpenedRecommendation;
	recommendationId: string;
	fromName: string;
	onClose: () => void;
}) {
	const router = useRouter();
	const [saved, setSaved] = useState<"no" | "saving" | "yes" | "failed">("no");
	const kind = opened.mediaKind === "movie" ? "film" : "show";

	const save = useCallback(async () => {
		setSaved("saving");
		const res = await postRecommendationAction(
			recommendationId,
			"accept",
		).catch(() => null);
		setSaved(res?.ok ? "yes" : "failed");
	}, [recommendationId]);

	return (
		<div className="fade-in-0 slide-in-from-bottom-2 flex w-full animate-in flex-col items-center gap-5 duration-300 motion-reduce:animate-none">
			<div className="flex flex-col items-center gap-1.5">
				<p className="text-muted-foreground text-sm">{fromName} recommends</p>
				<DialogTitle className="text-balance font-semibold text-2xl text-foreground tracking-tight">
					{opened.title ?? `A ${kind} for mature audiences`}
				</DialogTitle>
				{opened.detail ? (
					<p className="text-pretty text-foreground/80">{opened.detail}</p>
				) : null}
			</div>
			<div className="flex w-full flex-col gap-2">
				<Button
					className="w-full"
					onClick={() => {
						onClose();
						router.push(opened.href as never);
					}}
					size="pill"
					type="button"
				>
					View {kind}
				</Button>
				<Button
					className="w-full"
					disabled={saved === "saving" || saved === "yes"}
					onClick={() => void save()}
					size="pill"
					type="button"
					variant="secondary"
				>
					{saved === "saving"
						? "Adding…"
						: saved === "yes"
							? "On your watchlist"
							: "Add to watchlist"}
				</Button>
				<p className="text-destructive text-sm empty:hidden" role="status">
					{saved === "failed"
						? "Couldn't add it to your watchlist. Try again."
						: null}
				</p>
			</div>
		</div>
	);
}
