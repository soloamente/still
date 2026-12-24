"use client";

import { type ChangeEvent, useRef, useState } from "react";

import { removeVideo, uploadVideo } from "@/components/link-previews/tool-api";
import { formatMegabytes } from "@/components/link-previews/tool-state";
import type { LinkPreviewVideo } from "@/lib/link-previews/types";

const VIDEO_LIMIT = 8 * 1024 * 1024;
const MESSAGES_LIMIT = 10_000_000;
const MP4_BRANDS = new Set([
	"isom",
	"iso2",
	"iso3",
	"iso4",
	"iso5",
	"iso6",
	"mp41",
	"mp42",
	"avc1",
	"M4V ",
	"mmp4",
	"MSNV",
	"dash",
]);

export function looksLikeVideo(file: File): boolean {
	return (
		file.type.startsWith("video/") || /\.(mp4|m4v|mov|webm)$/i.test(file.name)
	);
}

async function isMp4(file: File): Promise<boolean> {
	const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
	const text = String.fromCharCode(...head);
	return text.slice(4, 8) === "ftyp" && MP4_BRANDS.has(text.slice(8, 12));
}

function readVideoSize(
	file: File,
): Promise<{ width: number; height: number } | string> {
	return new Promise((resolve) => {
		const url = URL.createObjectURL(file);
		const video = document.createElement("video");
		video.muted = true;
		video.preload = "metadata";
		const done = (value: { width: number; height: number } | string) => {
			URL.revokeObjectURL(url);
			resolve(value);
		};
		video.onloadedmetadata = () => {
			if (!video.videoWidth || !video.videoHeight)
				done("This video has no picture.");
			else done({ width: video.videoWidth, height: video.videoHeight });
		};
		video.onerror = () => done("This browser can’t read that video.");
		video.src = url;
	});
}

export interface VideoState {
	video: LinkPreviewVideo | undefined;
	videoBytes: number | null;
}

type UseVideoActionsArgs = {
	id: string;
	onChange: (next: VideoState) => void;
};

export function useVideoActions({ id, onChange }: UseVideoActionsArgs) {
	const [isBusy, setIsBusy] = useState(false);
	const [note, setNote] = useState<string | null>(null);

	const addFile = async (file: File) => {
		if (!(await isMp4(file))) {
			setNote(
				"That isn’t an MP4 video. Export it as MP4 (H.264) and try again.",
			);
			return;
		}
		if (file.size > VIDEO_LIMIT) {
			setNote(
				`Videos can be up to 8.4 MB. This one is ${formatMegabytes(file.size)}.`,
			);
			return;
		}
		const size = await readVideoSize(file);
		if (typeof size === "string") {
			setNote(size);
			return;
		}
		setIsBusy(true);
		setNote("Uploading the video…");
		const result = await uploadVideo(id, file, size);
		setIsBusy(false);
		if (!result.ok) {
			setNote(result.error);
			return;
		}
		setNote(null);
		onChange({ video: result.value.video, videoBytes: result.value.bytes });
	};

	const remove = async (src: string) => {
		setIsBusy(true);
		const result = await removeVideo(id);
		setIsBusy(false);
		if (!result.ok) {
			setNote(result.error);
			return;
		}
		setNote(`Video removed. The file is still at ${result.value.kept ?? src}.`);
		onChange({ video: undefined, videoBytes: null });
	};

	return { isBusy, note, setNote, addFile, remove };
}

type VideoButtonsProps = {
	video: LinkPreviewVideo | undefined;
	isBusy: boolean;
	onFile: (file: File) => void;
	onRemove: () => void;
};

export function VideoButtons({
	video,
	isBusy,
	onFile,
	onRemove,
}: VideoButtonsProps) {
	const inputRef = useRef<HTMLInputElement>(null);
	const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (file) onFile(file);
	};
	return (
		<>
			<button
				type="button"
				className="lp-quiet"
				disabled={isBusy}
				onClick={() => inputRef.current?.click()}
			>
				{video ? "Replace video" : "Add video"}
			</button>
			{video ? (
				<button
					type="button"
					className="lp-quiet"
					disabled={isBusy}
					onClick={onRemove}
				>
					Remove video
				</button>
			) : null}
			<input
				ref={inputRef}
				type="file"
				accept="video/mp4"
				hidden
				aria-label="Video file"
				onChange={handleChange}
			/>
		</>
	);
}

type VideoPreviewProps = {
	video: LinkPreviewVideo;
	videoBytes: number | null;
	imageBytes: number | null;
};

export function VideoPreview({
	video,
	videoBytes,
	imageBytes,
}: VideoPreviewProps) {
	const url = `${video.src.replace(/^public/, "")}${video.version ? `?v=${video.version}` : ""}`;
	const dims = `${video.width}×${video.height}`;
	const total = (videoBytes ?? 0) + (imageBytes ?? 0);
	return (
		<div className="lp-video">
			<video
				src={url}
				muted
				loop
				autoPlay
				playsInline
				aria-label="Video preview"
			/>
			<div className="lp-video-meta">
				<span className="lp-video-size">
					{videoBytes === null
						? `File missing: ${video.src}, ${dims}`
						: `${formatMegabytes(videoBytes)}, ${dims}`}
				</span>
				<span>Plays in Messages. Other apps show the image.</span>
				{total > MESSAGES_LIMIT ? (
					<span className="lp-alert" role="alert">
						<span className="lp-dot" />
						The saved image and this video come to {formatMegabytes(total)},
						over the 10 MB Messages loads for one link.
					</span>
				) : null}
			</div>
		</div>
	);
}
