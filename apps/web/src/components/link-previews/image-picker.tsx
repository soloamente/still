/* biome-ignore-all lint/performance/noImgElement: dev-only tool thumbnails load source files directly */
"use client";

import {
	type ChangeEvent,
	type KeyboardEvent,
	useEffect,
	useRef,
	useState,
} from "react";

import { checkImageFile, sourceUrl } from "@/components/link-previews/tool-api";
import type { LinkPreviewSourceOption } from "@/lib/link-previews/types";

export type PickerChoice = { kind: "source"; src: string } | { kind: "sheet" };

type ImagePickerProps = {
	sources: LinkPreviewSourceOption[];
	/** The sheet the page had when the tool loaded, if any. */
	originalSheet: string[] | null;
	/** `"sheet"` when the page shows its sheet, a source path, or null for none. */
	current: string | null;
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
	onChoose: (choice: PickerChoice) => void;
	/** Uploads and chooses the file; resolves to an error sentence or null. */
	onUpload: (file: File) => Promise<string | null>;
};

export function Chevron() {
	return (
		<svg
			className="lp-chevron"
			width="12"
			height="12"
			viewBox="0 0 12 12"
			aria-hidden="true"
		>
			<path
				d="M3 4.5 6 7.5 9 4.5"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

interface PickerOption {
	key: string;
	choice: PickerChoice;
	label: string;
	thumb: string;
}

export function ImagePicker({
	sources,
	originalSheet,
	current,
	isOpen,
	onOpenChange,
	onChoose,
	onUpload,
}: ImagePickerProps) {
	const rootRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
	const fileRef = useRef<HTMLInputElement>(null);
	const [isUploading, setIsUploading] = useState(false);
	const [uploadError, setUploadError] = useState<string | null>(null);

	const options: PickerOption[] = [
		...(originalSheet?.[0]
			? [
					{
						key: "sheet",
						choice: { kind: "sheet" } as const,
						label: `Sheet of ${originalSheet.length}`,
						thumb: sourceUrl(originalSheet[0]),
					},
				]
			: []),
		...sources.map((source) => ({
			key: source.src,
			choice: { kind: "source", src: source.src } as const,
			label: source.label,
			thumb: sourceUrl(source.src),
		})),
	];
	const selectedIndex = options.findIndex((o) =>
		o.choice.kind === "sheet" ? current === "sheet" : o.choice.src === current,
	);
	const selected = options[selectedIndex];

	useEffect(() => {
		if (!isOpen) return;
		optionRefs.current[Math.max(0, selectedIndex)]?.focus();
		const onPointerDown = (event: PointerEvent) => {
			if (!rootRef.current?.contains(event.target as Node)) onOpenChange(false);
		};
		document.addEventListener("pointerdown", onPointerDown);
		return () => document.removeEventListener("pointerdown", onPointerDown);
	}, [isOpen, selectedIndex, onOpenChange]);

	const close = (returnFocus: boolean) => {
		onOpenChange(false);
		if (returnFocus) buttonRef.current?.focus();
	};

	const choose = (choice: PickerChoice) => {
		onChoose(choice);
		close(true);
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (event.key === "Escape") {
			event.preventDefault();
			close(true);
		}
	};

	const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) return;
		const refusal = checkImageFile(file);
		if (refusal) {
			setUploadError(refusal);
			return;
		}
		setIsUploading(true);
		setUploadError(null);
		const error = await onUpload(file);
		setIsUploading(false);
		if (error) setUploadError(error);
		else close(true);
	};

	const name = selected?.label ?? "None";

	return (
		<div className="lp-picker" ref={rootRef}>
			{isOpen ? (
				<div className="lp-popover">
					<div
						className="lp-popover-grid"
						role="listbox"
						onKeyDown={handleKeyDown}
						aria-label="Image source"
					>
						{options.map((option, i) => (
							<button
								key={option.key}
								ref={(el) => {
									optionRefs.current[i] = el;
								}}
								type="button"
								role="option"
								aria-selected={i === selectedIndex}
								className="lp-option"
								onClick={() => choose(option.choice)}
							>
								<img src={option.thumb} alt="" loading="lazy" />
								<span className="lp-option-name">{option.label}</span>
							</button>
						))}
					</div>
					<div className="lp-popover-footer">
						<button
							type="button"
							className="lp-quiet"
							disabled={isUploading}
							onClick={() => fileRef.current?.click()}
						>
							{isUploading ? "Uploading…" : "Upload"}
						</button>
						<span role="status">
							{uploadError ?? "PNG, JPEG or WebP, up to 10 MB"}
						</span>
						<input
							ref={fileRef}
							type="file"
							accept="image/png,image/jpeg,image/webp"
							hidden
							aria-label="Image file"
							onChange={handleFile}
						/>
					</div>
				</div>
			) : null}
			<button
				ref={buttonRef}
				type="button"
				className="lp-picker-button"
				aria-haspopup="listbox"
				onKeyDown={handleKeyDown}
				aria-expanded={isOpen}
				aria-label={`Image source: ${name}`}
				onClick={() => onOpenChange(!isOpen)}
			>
				{selected ? (
					<img className="lp-picker-thumb" src={selected.thumb} alt="" />
				) : (
					<span className="lp-picker-thumb" />
				)}
				<span className="lp-picker-name">{name}</span>
				<Chevron />
			</button>
		</div>
	);
}
