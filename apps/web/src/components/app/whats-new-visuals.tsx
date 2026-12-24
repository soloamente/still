"use client";

import { cn } from "@still/ui/lib/utils";
import { Fingerprint, Mail } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import type { ReactNode } from "react";

import { SocialProviderIcon } from "@/components/auth/social-provider-icon";
import { musicCoverUrl } from "@/lib/music/music-cover";
import { SOCIAL_PROVIDER_IDS } from "@/lib/social-sign-in";
import { tmdbBackdropUrlFromPath } from "@/lib/tmdb-backdrop-url";
import { tmdbPosterUrlFromPath } from "@/lib/tmdb-poster-url";
import type { WhatsNewVisualId } from "@/lib/whats-new-releases";

/**
 * Coded illustrations for What's New slides: small mock-ups of the feature,
 * drawn with the app's own surfaces so they follow every theme.
 */

function igdbCover(imageId: string): string {
	return `https://images.igdb.com/igdb/image/upload/t_cover_big_2x/${imageId}.jpg`;
}

const ALBUM_COVERS = [
	{
		src: musicCoverUrl(
			"https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/0c/06/05/0c060581-6242-6a2a-a677-20170f2cf8da/886447710180.jpg/600x600bb.jpg",
			250,
		),
		alt: "IGOR",
	},
	{
		src: musicCoverUrl(
			"https://coverartarchive.org/release/8294645a-f996-44b6-9060-7f189b9f59f3/32623366008",
			250,
		),
		alt: "Blonde",
	},
	{
		src: musicCoverUrl(
			"https://coverartarchive.org/release/ab97a501-5505-427a-b9cd-81e3e6c1085c/40476627968",
			250,
		),
		alt: "GNX",
	},
] as const;

const GAME_COVERS = [
	{ src: igdbCover("cocv5r"), alt: "The Legend of Zelda: Ocarina of Time" },
	{ src: igdbCover("codxst"), alt: "Path of Exile 2" },
	{ src: igdbCover("cocv1v"), alt: "Grand Theft Auto VI" },
] as const;

const COVER_TILT = [
	"-rotate-6 translate-y-3",
	"z-10 scale-110",
	"rotate-6 translate-y-3",
] as const;

const GAME_STATUSES = ["Playing", "Finished", "Dropped"] as const;

const CONTINUE_ROWS = [
	{
		poster: "/anFx9aTOOYqgS3v7x3R84Kz67ly.jpg",
		title: "Breaking Bad",
		episode: "S3 · E4",
		progress: 0.62,
	},
	{
		poster: "/dmo6TYuuJgaYinXBPjrgG9mB5od.jpg",
		title: "The Last of Us",
		episode: "S2 · E2",
		progress: 0.3,
	},
] as const;

const CODE_SLOTS = [
	{ id: "a", digit: "4" },
	{ id: "b", digit: "8" },
	{ id: "c", digit: "1" },
	{ id: "d", digit: "" },
	{ id: "e", digit: "" },
	{ id: "f", digit: "" },
] as const;

const CHIP = "rounded-full px-3 py-1 font-medium text-xs";

const RISE_EASE = [0.22, 1, 0.36, 1] as const;

/** Children rise in one after another while the slide is in front. */
function Rise({
	playing,
	index,
	className,
	children,
}: {
	playing: boolean;
	index: number;
	className?: string;
	children: ReactNode;
}) {
	const reduceMotion = useReducedMotion() ?? false;
	const hidden = !playing && !reduceMotion;
	return (
		<motion.div
			className={className}
			initial={false}
			animate={hidden ? { opacity: 0, y: 12 } : { opacity: 1, y: 0 }}
			transition={{
				duration: reduceMotion ? 0 : 0.45,
				delay: playing && !reduceMotion ? 0.12 + index * 0.08 : 0,
				ease: RISE_EASE,
			}}
		>
			{children}
		</motion.div>
	);
}

function Art({
	src,
	alt,
	sizes,
	className,
}: {
	src: string | null;
	alt: string;
	sizes: string;
	className?: string;
}) {
	return (
		<div className={cn("relative overflow-hidden bg-card", className)}>
			{src ? (
				<Image
					src={src}
					alt={alt}
					fill
					sizes={sizes}
					className="object-cover"
					unoptimized
				/>
			) : null}
		</div>
	);
}

function MusicVisual({ playing }: { playing: boolean }) {
	return (
		<div className="flex w-full flex-col items-center gap-6">
			<Rise playing={playing} index={0} className="flex items-end -space-x-5">
				{ALBUM_COVERS.map((cover, i) => (
					<Art
						key={cover.alt}
						src={cover.src}
						alt={cover.alt}
						sizes="120px"
						className={cn("aspect-square w-24 rounded-xl", COVER_TILT[i])}
					/>
				))}
			</Rise>
			<Rise
				playing={playing}
				index={1}
				className="flex w-full max-w-64 items-center justify-between gap-3 rounded-2xl bg-card p-4"
			>
				<div className="min-w-0">
					<p className="font-semibold">Blonde</p>
					<p className="text-muted-foreground text-sm">Frank Ocean · 2016</p>
				</div>
				<span className="font-semibold text-2xl tabular-nums">9.2</span>
			</Rise>
		</div>
	);
}

function GamesVisual({ playing }: { playing: boolean }) {
	return (
		<div className="flex w-full flex-col items-center gap-8">
			<Rise playing={playing} index={0} className="flex items-end -space-x-5">
				{GAME_COVERS.map((cover, i) => (
					<Art
						key={cover.alt}
						src={cover.src}
						alt={cover.alt}
						sizes="120px"
						className={cn("aspect-3/4 w-24 rounded-xl", COVER_TILT[i])}
					/>
				))}
			</Rise>
			<Rise
				playing={playing}
				index={1}
				className="flex w-full max-w-64 flex-col gap-3 rounded-2xl bg-card p-3"
			>
				<div className="flex gap-1 rounded-full bg-background p-1">
					{GAME_STATUSES.map((status) => (
						<span
							key={status}
							className={cn(
								CHIP,
								"flex-1 px-2 text-center",
								status === "Finished"
									? "bg-card text-foreground"
									: "text-muted-foreground",
							)}
						>
							{status}
						</span>
					))}
				</div>
				<div className="flex items-baseline justify-between px-1">
					<span className="font-semibold text-2xl tabular-nums">8.5</span>
					<span className="text-muted-foreground text-sm">42 hours · PC</span>
				</div>
			</Rise>
		</div>
	);
}

function TodayVisual({ playing }: { playing: boolean }) {
	return (
		<Rise
			playing={playing}
			index={0}
			className="relative aspect-4/5 w-full max-w-72 overflow-hidden rounded-3xl bg-card"
		>
			<Art
				src={tmdbBackdropUrlFromPath("/8sNiAPPYU14PUepFNeSNGUTiHW.jpg", "w780")}
				alt="Interstellar"
				sizes="300px"
				className="absolute inset-0"
			/>
			<div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/30 to-transparent" />
			<span
				className={cn(CHIP, "absolute top-3 left-3 bg-black/55 text-white")}
			>
				Today's pick
			</span>
			<div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-4 text-white">
				<div>
					<p className="font-semibold text-xl">Interstellar</p>
					<p className="text-sm text-white/70">2014 · Matches your taste</p>
				</div>
				<Rise playing={playing} index={2} className="flex gap-2">
					<span className={cn(CHIP, "bg-white text-black")}>Watched</span>
					<span className={cn(CHIP, "bg-white/15")}>Not interested</span>
				</Rise>
			</div>
		</Rise>
	);
}

function WatchTonightVisual({ playing }: { playing: boolean }) {
	return (
		<div className="flex w-full max-w-72 flex-col gap-3">
			<Rise
				playing={playing}
				index={0}
				className="flex gap-3 rounded-2xl bg-card p-3"
			>
				<Art
					src={tmdbPosterUrlFromPath(
						"/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg",
						"w342",
					)}
					alt="Parasite"
					sizes="96px"
					className="aspect-2/3 w-24 shrink-0 rounded-xl"
				/>
				<div className="flex min-w-0 flex-col gap-2 py-1">
					<span className="text-muted-foreground text-xs">Watch tonight</span>
					<p className="font-semibold text-lg leading-tight">Parasite</p>
					<span className={cn(CHIP, "w-fit bg-background")}>
						On your services
					</span>
					<span className={cn(CHIP, "w-fit bg-background")}>
						Saved in March
					</span>
				</div>
			</Rise>
			<Rise playing={playing} index={1} className="flex flex-col gap-2">
				<span className="px-1 text-muted-foreground text-xs">
					Continue watching
				</span>
				{CONTINUE_ROWS.map((row) => (
					<div
						key={row.title}
						className="flex items-center gap-3 rounded-2xl bg-card p-2"
					>
						<Art
							src={tmdbPosterUrlFromPath(row.poster, "w92")}
							alt={row.title}
							sizes="40px"
							className="aspect-2/3 w-9 shrink-0 rounded-lg"
						/>
						<div className="flex min-w-0 flex-1 flex-col gap-1.5">
							<div className="flex justify-between gap-2 text-sm">
								<span className="truncate font-medium">{row.title}</span>
								<span className="shrink-0 text-muted-foreground">
									{row.episode}
								</span>
							</div>
							<div className="h-1 rounded-full bg-background">
								<div
									className="h-full rounded-full bg-foreground"
									style={{ width: `${row.progress * 100}%` }}
								/>
							</div>
						</div>
					</div>
				))}
			</Rise>
		</div>
	);
}

function SignInVisual({ playing }: { playing: boolean }) {
	return (
		<div className="flex w-full max-w-64 flex-col gap-2.5">
			<Rise
				playing={playing}
				index={0}
				className="flex items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-background"
			>
				<Fingerprint aria-hidden className="size-5" />
				<span className="font-medium text-sm">Sign in with a passkey</span>
			</Rise>
			<Rise
				playing={playing}
				index={1}
				className="flex flex-col gap-3 rounded-2xl bg-card p-4"
			>
				<div className="flex items-center gap-3 text-sm">
					<Mail aria-hidden className="size-5 text-muted-foreground" />
					<span className="font-medium">Email me a code</span>
				</div>
				<div className="flex gap-1.5">
					{CODE_SLOTS.map((slot) => (
						<span
							key={slot.id}
							className="flex h-9 flex-1 items-center justify-center rounded-lg bg-background font-semibold tabular-nums"
						>
							{slot.digit}
						</span>
					))}
				</div>
			</Rise>
			<Rise
				playing={playing}
				index={2}
				className="flex justify-between gap-1 rounded-2xl bg-card p-2"
			>
				{SOCIAL_PROVIDER_IDS.map((provider) => (
					<span
						key={provider}
						className="flex size-8 items-center justify-center rounded-full bg-background"
					>
						<SocialProviderIcon provider={provider} className="size-4" />
					</span>
				))}
			</Rise>
		</div>
	);
}

const VISUALS: Record<
	WhatsNewVisualId,
	(props: { playing: boolean }) => ReactNode
> = {
	music: MusicVisual,
	games: GamesVisual,
	today: TodayVisual,
	"watch-tonight": WatchTonightVisual,
	"sign-in": SignInVisual,
};

/** Fills the slide's media panel with the illustration for `visual`. */
export function WhatsNewVisual({
	visual,
	ariaLabel,
	playing,
}: {
	visual: WhatsNewVisualId;
	ariaLabel: string;
	playing: boolean;
}) {
	const Visual = VISUALS[visual];
	return (
		<div
			role="img"
			aria-label={ariaLabel}
			className="absolute inset-0 flex items-center justify-center p-6"
		>
			<Visual playing={playing} />
		</div>
	);
}
