"use client";

import {
	type DragEvent,
	type KeyboardEvent,
	type PointerEvent,
	useEffect,
	useRef,
	useState,
} from "react";

import { EditableLabel } from "@/components/link-previews/editable-label";
import { EditableTitle } from "@/components/link-previews/editable-title";
import {
	ImagePicker,
	type PickerChoice,
} from "@/components/link-previews/image-picker";
import { ScaledFrame } from "@/components/link-previews/scaled-frame";
import { Segmented } from "@/components/link-previews/segmented";
import { checkImageFile, sourceUrl } from "@/components/link-previews/tool-api";
import {
	looksLikeVideo,
	useVideoActions,
	VideoButtons,
	VideoPreview,
	type VideoState,
} from "@/components/link-previews/video-controls";
import { useTitleFit } from "@/lib/link-previews/fit-title";
import { templateUses } from "@/lib/link-previews/template-names";
import {
	frameImageBox,
	frameTitleBox,
	LinkPreviewFrame,
} from "@/lib/link-previews/templates";
import {
	isSingleImage,
	type LinkPreviewEntry,
	type LinkPreviewLayout,
	type LinkPreviewSheetSource,
	type LinkPreviewSourceOption,
	type LinkPreviewSystem,
	type LinkPreviewTheme,
	type LinkPreviewVideo,
	resolveEntryLayout,
} from "@/lib/link-previews/types";

export type EntryEdit = (
	mutate: (entry: LinkPreviewEntry) => LinkPreviewEntry,
	mergeKey: string | null,
) => void;

type PageViewProps = {
	entry: LinkPreviewEntry;
	system: LinkPreviewSystem;
	sources: LinkPreviewSourceOption[];
	originalSheet: LinkPreviewSheetSource | null;
	/** The page has a manifest entry (its image was saved at least once). */
	hasEntry: boolean;
	video: LinkPreviewVideo | undefined;
	imageBytes: number | null;
	videoBytes: number | null;
	onEdit: EntryEdit;
	onUpload: (file: File) => Promise<LinkPreviewSourceOption | string>;
	onVideoChange: (next: VideoState) => void;
};

const NUDGE = 10;
const NUDGE_FAST = 50;
const NO_ENTRY_VIDEO = "Save this page’s image before adding a video.";

function round3(n: number): number {
	return Math.round(n * 1000) / 1000;
}

function clamp01(n: number): number {
	return Math.min(1, Math.max(0, n));
}

function useNaturalSize(
	url: string | null,
): { width: number; height: number } | null {
	const [size, setSize] = useState<{ width: number; height: number } | null>(
		null,
	);
	useEffect(() => {
		setSize(null);
		if (!url) return;
		const img = new Image();
		img.onload = () =>
			setSize({ width: img.naturalWidth, height: img.naturalHeight });
		img.src = url;
		return () => {
			img.onload = null;
		};
	}, [url]);
	return size;
}

export function PageView({
	entry,
	system,
	sources,
	originalSheet,
	hasEntry,
	video,
	imageBytes,
	videoBytes,
	onEdit,
	onUpload,
	onVideoChange,
}: PageViewProps) {
	const uses = templateUses(system.template);
	const layout = resolveEntryLayout(entry);
	const shownLayout: LinkPreviewLayout =
		layout === "type-and-image" && !uses.image ? "type-only" : layout;
	const [isPickerOpen, setIsPickerOpen] = useState(false);
	const [pendingLayout, setPendingLayout] = useState<LinkPreviewLayout | null>(
		null,
	);
	const [dropNote, setDropNote] = useState<string | null>(null);
	const [isDropping, setIsDropping] = useState(false);
	const videoActions = useVideoActions({
		id: entry.id,
		onChange: onVideoChange,
	});

	const titleBox = frameTitleBox(entry, system);
	const fit = useTitleFit(
		entry.title,
		titleBox ?? { width: 1, height: 1 },
		system,
		null,
	);
	const isOverflowing = titleBox !== null && fit?.overflow === true;

	const image = entry.image;
	const imageBox = frameImageBox(entry, system);
	const single = isSingleImage(image) ? image : null;
	const showsImage = shownLayout !== "type-only";
	const natural = useNaturalSize(
		single && showsImage ? sourceUrl(single.src) : null,
	);
	const canShowImage = uses.image || layout === "image-only";

	/* ------------------------------------------------------------ layout + source */

	const applyLayout = (next: LinkPreviewLayout) => {
		if (next === "type-only") {
			setPendingLayout(null);
			onEdit((e) => ({ ...e, layout: "type-only" }), null);
			return;
		}
		const fallback =
			entry.image ??
			originalSheet ??
			(sources[0] ? { src: sources[0].src, focus: { x: 0.5, y: 0.5 } } : null);
		if (!fallback) {
			setPendingLayout(next);
			setIsPickerOpen(true);
			return;
		}
		setPendingLayout(null);
		onEdit((e) => ({ ...e, layout: next, image: e.image ?? fallback }), null);
	};

	const choose = (choice: PickerChoice) => {
		const nextImage =
			choice.kind === "sheet"
				? originalSheet
				: { src: choice.src, focus: { x: 0.5, y: 0.5 } };
		if (!nextImage) return;
		const sameSource =
			choice.kind === "source"
				? single?.src === choice.src
				: image !== null && "sheet" in image;
		const switchLayout =
			pendingLayout ??
			(shownLayout === "type-only"
				? uses.image
					? "type-and-image"
					: "image-only"
				: null);
		setPendingLayout(null);
		if (sameSource && !switchLayout) return;
		onEdit(
			(e) => ({
				...e,
				image: sameSource ? e.image : nextImage,
				...(switchLayout ? { layout: switchLayout } : {}),
			}),
			null,
		);
	};

	const upload = async (file: File): Promise<string | null> => {
		const result = await onUpload(file);
		if (typeof result === "string") return result;
		choose({ kind: "source", src: result.src });
		return null;
	};

	/* ------------------------------------------------------------ crop */

	const drag = useRef<{
		x: number;
		y: number;
		focus: { x: number; y: number };
		at: number;
	} | null>(null);
	const [isDragging, setIsDragging] = useState(false);

	const slack = () => {
		if (!single || !imageBox || !natural) return { x: 0, y: 0 };
		const cover =
			Math.max(
				imageBox.width / natural.width,
				imageBox.height / natural.height,
			) * (single.zoom ?? 1);
		return {
			x: natural.width * cover - imageBox.width,
			y: natural.height * cover - imageBox.height,
		};
	};

	const moveFocus = (
		start: { x: number; y: number },
		dx: number,
		dy: number,
		mergeKey: string,
	) => {
		const s = slack();
		const x = s.x > 0.5 ? round3(clamp01(start.x - dx / s.x)) : start.x;
		const y = s.y > 0.5 ? round3(clamp01(start.y - dy / s.y)) : start.y;
		onEdit(
			(e) =>
				isSingleImage(e.image)
					? { ...e, image: { ...e.image, focus: { x, y } } }
					: e,
			mergeKey,
		);
	};

	const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
		if (event.button !== 0 || !single) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		event.currentTarget.focus();
		drag.current = {
			x: event.clientX,
			y: event.clientY,
			focus: single.focus,
			at: Date.now(),
		};
		setIsDragging(true);
	};

	const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
		const start = drag.current;
		if (!start || !imageBox) return;
		const onScreen =
			event.currentTarget.getBoundingClientRect().width / imageBox.width;
		moveFocus(
			start.focus,
			(event.clientX - start.x) / onScreen,
			(event.clientY - start.y) / onScreen,
			`crop:${entry.id}:${start.at}`,
		);
	};

	const endDrag = () => {
		drag.current = null;
		setIsDragging(false);
	};

	const handleCropKey = (event: KeyboardEvent<HTMLDivElement>) => {
		if (!single) return;
		const step = event.shiftKey ? NUDGE_FAST : NUDGE;
		const delta: Record<string, [number, number]> = {
			ArrowLeft: [-step, 0],
			ArrowRight: [step, 0],
			ArrowUp: [0, -step],
			ArrowDown: [0, step],
		};
		const move = delta[event.key];
		if (!move) return;
		event.preventDefault();
		moveFocus(single.focus, move[0], move[1], `nudge:${entry.id}`);
	};

	/* ------------------------------------------------------------ drop */

	const acceptsDrop = canShowImage || hasEntry;

	const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
		if (!acceptsDrop || !event.dataTransfer.types.includes("Files")) return;
		event.preventDefault();
		setIsDropping(true);
	};

	const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
		event.preventDefault();
		setIsDropping(false);
		const files = Array.from(event.dataTransfer.files);
		const videoFile = files.find(looksLikeVideo);
		if (videoFile) {
			if (!hasEntry) setDropNote(NO_ENTRY_VIDEO);
			else await videoActions.addFile(videoFile);
			return;
		}
		const imageFile = files.find((f) =>
			/^image\/(png|jpeg|webp)$/.test(f.type),
		);
		if (!imageFile || !canShowImage) {
			setDropNote(
				!canShowImage
					? "Drop an MP4 video."
					: hasEntry
						? "Drop a PNG, JPEG or WebP image, or an MP4 video."
						: "Drop a PNG, JPEG or WebP image. A video can be added once this page’s image is saved.",
			);
			return;
		}
		const refusal = checkImageFile(imageFile);
		if (refusal) {
			setDropNote(refusal);
			return;
		}
		setDropNote("Uploading…");
		const error = await upload(imageFile);
		setDropNote(error);
	};

	/* ------------------------------------------------------------ render */

	const layoutOptions = uses.image
		? [
				{ value: "type-only" as const, label: "Text" },
				{ value: "type-and-image" as const, label: "Text & Image" },
				{ value: "image-only" as const, label: "Image" },
			]
		: [
				{ value: "type-only" as const, label: "Text" },
				{ value: "image-only" as const, label: "Image" },
			];

	const pickerCurrent =
		image === null ? null : "sheet" in image ? "sheet" : image.src;
	const note = dropNote ?? videoActions.note;
	const showPicker = shownLayout !== "type-only" || pendingLayout !== null;

	return (
		<div className="lp-workspace">
			<ScaledFrame
				isDropping={isDropping}
				onDragOver={handleDragOver}
				onDragLeave={() => setIsDropping(false)}
				onDrop={handleDrop}
			>
				<LinkPreviewFrame
					entry={entry}
					system={system}
					resolveSrc={sourceUrl}
					renderTitle={({ text, style }) => (
						<EditableTitle
							value={text}
							style={style}
							onChange={(next) =>
								onEdit(
									(e) => ({ ...e, title: next }),
									`title:${entry.id}:${next.split("\n").length}`,
								)
							}
						/>
					)}
					renderLabel={({ text, style }) => (
						<EditableLabel
							value={text}
							style={style}
							onChange={(next) =>
								onEdit((e) => {
									const fallback = system.label ?? system.domain;
									const { label: _previous, ...rest } = e;
									return next === "" || next === fallback
										? rest
										: { ...rest, label: next };
								}, `label:${entry.id}`)
							}
						/>
					)}
				/>
				{single && imageBox && showsImage ? (
					// biome-ignore lint/a11y/useSemanticElements: a drag surface, not a fieldset
					<div
						className="lp-crop"
						role="group"
						aria-label="Image crop. Drag or use the arrow keys to move the image."
						// biome-ignore lint/a11y/noNoninteractiveTabindex: the crop target is moved with the arrow keys
						tabIndex={0}
						data-dragging={isDragging ? "true" : undefined}
						style={{
							left: imageBox.x,
							top: imageBox.y,
							width: imageBox.width,
							height: imageBox.height,
						}}
						onPointerDown={handlePointerDown}
						onPointerMove={handlePointerMove}
						onPointerUp={endDrag}
						onPointerCancel={endDrag}
						onKeyDown={handleCropKey}
					/>
				) : null}
			</ScaledFrame>

			<div className="lp-controls">
				{uses.theme && shownLayout !== "image-only" ? (
					<Segmented<LinkPreviewTheme>
						label="Theme"
						value={entry.theme}
						options={[
							{ value: "light", label: "Light" },
							{ value: "dark", label: "Dark" },
						]}
						onChange={(theme) => onEdit((e) => ({ ...e, theme }), null)}
					/>
				) : null}
				<Segmented<LinkPreviewLayout>
					label="Layout"
					value={pendingLayout ?? shownLayout}
					options={layoutOptions}
					onChange={applyLayout}
				/>
				{showPicker ? (
					<ImagePicker
						sources={sources}
						originalSheet={originalSheet?.sheet ?? null}
						current={pickerCurrent}
						isOpen={isPickerOpen}
						onOpenChange={setIsPickerOpen}
						onChoose={choose}
						onUpload={upload}
					/>
				) : null}
				{hasEntry ? (
					<VideoButtons
						video={video}
						isBusy={videoActions.isBusy}
						onFile={(file) => void videoActions.addFile(file)}
						onRemove={() => video && void videoActions.remove(video.src)}
					/>
				) : null}
			</div>

			{video ? (
				<VideoPreview
					video={video}
					videoBytes={videoBytes}
					imageBytes={imageBytes}
				/>
			) : null}

			{(isOverflowing && shownLayout !== "image-only") || note ? (
				<div className="lp-status">
					{isOverflowing && shownLayout !== "image-only" ? (
						<span className="lp-alert" role="alert">
							<span className="lp-dot" />
							The title doesn’t fit, even at 40px. Shorten it or break it
							differently.
						</span>
					) : null}
					{note ? <span role="status">{note}</span> : null}
				</div>
			) : null}
		</div>
	);
}
