"use client";

import { CheckGlyph12 } from "@still/ui/icons/nucleo-ui/CheckGlyph12";
import { Loader4Glyph18 } from "@still/ui/icons/nucleo-ui/Loader4Glyph18";
import { cn } from "@still/ui/lib/utils";

import { CoverImage, PlayingBars } from "@/components/music/album-sleeve";
import { ProviderMark } from "@/components/music/music-marks";
import { authClient } from "@/lib/auth-client";
import type { NowListening } from "@/lib/music/music-types";
import {
	type PlayingSongName,
	useLogPlaying,
} from "@/lib/music/use-log-playing";
import { useMyListening } from "@/lib/music/use-my-listening";

/** Adds the playing song to the diary, then opens its log. Key it by song. */
export function LogPlayingButton({
	song,
	className,
	onOpen,
}: {
	song: PlayingSongName;
	className?: string;
	onOpen?: () => void;
}) {
	const { label, isLogged, isBusy, prepare, press } = useLogPlaying(
		song,
		onOpen,
	);
	return (
		<button
			type="button"
			aria-label={`${label}: ${song.title}`}
			aria-busy={isBusy || undefined}
			disabled={isBusy}
			onPointerEnter={prepare}
			onFocus={prepare}
			onClick={press}
			className={cn(
				"inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium tabular-nums outline-none transition-[background-color,scale] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-foreground active:scale-[0.96]",
				className,
			)}
		>
			{isBusy ? (
				<Loader4Glyph18 aria-hidden className="size-4 animate-spin" />
			) : isLogged ? (
				<CheckGlyph12 aria-hidden className="size-3" />
			) : null}
			{label}
		</button>
	);
}

function PlayingRow({
	now,
	className,
	onOpen,
}: {
	now: NowListening;
	className?: string;
	onOpen: () => void;
}) {
	return (
		<div
			className={cn(
				"flex min-w-0 items-center gap-3 rounded-2xl p-2 pr-3 text-left",
				className,
			)}
		>
			<span className="size-12 shrink-0 overflow-hidden rounded-[4px]">
				<CoverImage coverUrl={now.coverUrl} size={250} />
			</span>
			<div className="min-w-0 flex-1">
				<p className="truncate font-medium text-foreground text-sm">
					{now.title}
				</p>
				<p className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
					<ProviderMark provider={now.provider} />
					<span className="truncate">{now.artistName}</span>
					<PlayingBars isPlaying={now.isPlaying} className="h-2.5 w-3" />
				</p>
			</div>
			<LogPlayingButton
				song={now}
				onOpen={onOpen}
				className="h-10 min-w-28 bg-foreground px-4 text-background text-sm [@media(hover:hover)]:hover:bg-foreground/90"
			/>
		</div>
	);
}

/** What the viewer is playing on a connected service, ready to log. Else nothing. */
export function LogPlayingRow({
	className,
	onOpen,
}: {
	className?: string;
	onOpen: () => void;
}) {
	const { data: session } = authClient.useSession();
	const { now } = useMyListening(Boolean(session?.user));
	if (!now) return null;
	return (
		<PlayingRow
			key={`${now.title}|${now.artistName}`}
			now={now}
			className={className}
			onOpen={onOpen}
		/>
	);
}
