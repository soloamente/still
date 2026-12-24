"use client";

import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import { type ComponentProps, useState } from "react";

import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";

/**
 * A small card led by its picture: one subject, a title, one quiet line, and at most
 * one number or bar. Works on a page or inside a popup. Every part is a `span`, so a
 * card can also open from a name inside a paragraph.
 *
 * Parts read their color from `--art-card-surface`; override it to sit on another surface.
 */
export const ART_CARD_SURFACE_CLASS =
	"[--art-card-surface:color-mix(in_oklab,var(--background),var(--foreground)_7%)]";

type ArtImageProps = {
	src: string;
	sizes: string;
	className?: string;
};

/** Fades in once decoded, so a picture never paints in strips. */
function ArtImage({ src, sizes, className }: ArtImageProps) {
	const [isLoaded, setIsLoaded] = useState(false);
	return (
		<Image
			src={tmdbCorsSrc(src)}
			crossOrigin={tmdbCrossOrigin(src)}
			alt=""
			fill
			sizes={sizes}
			unoptimized
			draggable={false}
			onLoad={() => setIsLoaded(true)}
			className={cn(
				"object-cover transition-opacity duration-200 ease-out",
				!isLoaded && "opacity-0",
				className,
			)}
		/>
	);
}

export function ArtCard({ className, ...props }: ComponentProps<"span">) {
	return (
		<span
			className={cn(
				"relative flex h-59 w-85 max-w-full flex-col overflow-hidden rounded-[1.625rem] bg-(--art-card-surface) text-left font-sans text-foreground",
				ART_CARD_SURFACE_CLASS,
				className,
			)}
			{...props}
		/>
	);
}

/** Wide picture across the top that fades into the card. */
export function ArtCardBackdrop({
	src,
	className,
}: {
	src: string;
	className?: string;
}) {
	return (
		<span
			aria-hidden
			className={cn("absolute inset-x-0 top-0 h-49", className)}
		>
			<ArtImage src={src} sizes="340px" />
			<span className="absolute inset-0 bg-linear-to-b from-20% from-transparent via-(--art-card-surface)/85 via-70% to-(--art-card-surface) to-96%" />
		</span>
	);
}

/** Text row at the foot of the card. */
export function ArtCardRow({ className, ...props }: ComponentProps<"span">) {
	return (
		<span
			className={cn("relative flex items-end gap-3.5 px-4.5", className)}
			{...props}
		/>
	);
}

export function ArtCardPoster({
	src,
	className,
}: {
	src: string;
	className?: string;
}) {
	return (
		<span
			aria-hidden
			className={cn(
				"relative aspect-2/3 w-14 shrink-0 overflow-hidden rounded-[0.625rem] bg-foreground/8",
				className,
			)}
		>
			<ArtImage src={src} sizes="56px" />
		</span>
	);
}

/** The subject and its one quiet line. */
export function ArtCardHeading({
	title,
	meta,
}: {
	title: string;
	meta?: string | null;
}) {
	return (
		<span className="flex min-w-0 flex-1 flex-col">
			<span className="line-clamp-2 text-balance font-medium text-lg leading-snug">
				{title}
			</span>
			{meta ? (
				<span className="truncate text-foreground/65 text-sm tabular-nums">
					{meta}
				</span>
			) : null}
		</span>
	);
}

export function ArtCardScore({
	value,
	label,
}: {
	value: string;
	/** Read out with the number, which has no visible label. */
	label: string;
}) {
	return (
		<span className="shrink-0 font-medium text-3xl tabular-nums leading-none">
			<span className="sr-only">{label} </span>
			{value}
		</span>
	);
}

export function ArtCardMeter({
	value,
	max,
	label,
}: {
	value: number;
	max: number;
	label: string;
}) {
	return (
		<span className="relative flex items-center gap-3 px-4.5 text-[0.8125rem] text-foreground/65 tabular-nums leading-none">
			<span className="sr-only">{label}</span>
			<span aria-hidden>{value}</span>
			<span
				aria-hidden
				className="h-1.25 flex-1 overflow-hidden rounded-full bg-foreground/18"
			>
				<span
					className="block h-full rounded-r-full bg-foreground"
					style={{ width: `${(value / max) * 100}%` }}
				/>
			</span>
			<span aria-hidden>{max}</span>
		</span>
	);
}

/** Two or three small counts, each a number over its unit. */
export function ArtCardStats({
	stats,
}: {
	stats: { value: string; label: string }[];
}) {
	return (
		<span className="flex min-w-0 gap-4">
			{stats.map(({ value, label }) => (
				<span key={label} className="flex flex-col">
					<span className="font-medium text-lg tabular-nums leading-tight">
						{value}
					</span>{" "}
					<span className="text-[0.8125rem] text-foreground/65 leading-tight">
						{label}
					</span>
				</span>
			))}
		</span>
	);
}

const FAN_SLOT_CLASS = [
	"top-18 left-1/2 z-1 w-36 -translate-x-1/2",
	"top-24.5 left-8.5 w-30 opacity-40",
	"top-24.5 right-8.5 w-30 opacity-40",
] as const;

/** Up to three posters rising from the foot of the card, the first one in front. */
export function ArtCardFan({ posterUrls }: { posterUrls: string[] }) {
	return (
		<span aria-hidden className="absolute inset-0">
			{posterUrls.slice(0, FAN_SLOT_CLASS.length).map((src, index) => (
				<span
					key={src}
					className={cn(
						"absolute aspect-2/3 overflow-hidden rounded-[0.875rem]",
						FAN_SLOT_CLASS[index],
					)}
				>
					<ArtImage src={src} sizes="144px" />
				</span>
			))}
		</span>
	);
}
