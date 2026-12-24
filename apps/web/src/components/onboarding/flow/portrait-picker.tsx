"use client";

import { CameraGlyph18 } from "@still/ui/icons/nucleo-ui/CameraGlyph18";
import { UserGlyph18 } from "@still/ui/icons/nucleo-ui/UserGlyph18";
import { useState } from "react";

import { ImageCropDialog } from "@/components/profile/image-crop-dialog";
import { cropGifToFile } from "@/lib/crop-gif";
import { type CropAreaPixels, cropImageToFile } from "@/lib/crop-image";
import { errorCopy } from "@/lib/error-copy";
import {
	assertProfilePortraitUploadAllowed,
	isAnimatedGifUpload,
} from "@/lib/profile-media";
import { assertProfileMediaUploadSize } from "@/lib/profile-media-cache-key";
import {
	PROFILE_AVATAR_CROP_ASPECT,
	PROFILE_AVATAR_CROP_MAX_PX,
} from "@/lib/profile-portrait-shell";
import { toast } from "@/lib/toast";

const CROP_SIZE = {
	maxWidth: PROFILE_AVATAR_CROP_MAX_PX.width,
	maxHeight: PROFILE_AVATAR_CROP_MAX_PX.height,
};

function initialsOf(name: string): string {
	return name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((word) => word[0]?.toUpperCase())
		.join("");
}

/** The photo on the profile card, or initials until there is one. */
export function OnboardingPortrait({
	imageUrl,
	name,
	className,
}: {
	imageUrl: string | null;
	name: string;
	className: string;
}) {
	const [failedUrl, setFailedUrl] = useState<string | null>(null);
	return (
		<span
			className={`flex items-center justify-center overflow-hidden rounded-full bg-background font-semibold text-3xl text-foreground ${className}`}
		>
			{imageUrl && failedUrl !== imageUrl ? (
				// biome-ignore lint/performance/noImgElement: a local file or the sign-in provider's photo.
				<img
					alt=""
					className="size-full object-cover"
					onError={() => setFailedUrl(imageUrl)}
					referrerPolicy="no-referrer"
					src={imageUrl}
				/>
			) : (
				initialsOf(name) || (
					<UserGlyph18 aria-hidden className="size-10 text-muted-foreground" />
				)
			)}
		</span>
	);
}

export function PortraitPicker({
	imageUrl,
	name,
	isPro,
	onPick,
}: {
	imageUrl: string | null;
	name: string;
	isPro: boolean;
	onPick: (file: File) => void;
}) {
	const [crop, setCrop] = useState<{ src: string; isGif: boolean } | null>(
		null,
	);

	function closeCrop() {
		if (crop) URL.revokeObjectURL(crop.src);
		setCrop(null);
	}

	function choose(file: File | undefined) {
		if (!file) return;
		try {
			if (!file.type.startsWith("image/")) {
				throw new Error("Choose an image file.");
			}
			assertProfileMediaUploadSize(file);
			assertProfilePortraitUploadAllowed(file, isPro);
			setCrop({
				src: URL.createObjectURL(file),
				isGif: isAnimatedGifUpload(file),
			});
		} catch (error) {
			toast.error(errorCopy(error, "Couldn't use that image. Try another."));
		}
	}

	async function confirmCrop(area: CropAreaPixels) {
		if (!crop) return;
		try {
			const file = crop.isGif
				? await cropGifToFile(crop.src, area, {
						...CROP_SIZE,
						fileName: "avatar.gif",
					})
				: await cropImageToFile(crop.src, area, {
						...CROP_SIZE,
						fileName: "avatar.webp",
						quality: 0.9,
					});
			assertProfileMediaUploadSize(file);
			onPick(file);
		} catch (error) {
			toast.error(errorCopy(error, "Couldn't use that image. Try another."));
		} finally {
			closeCrop();
		}
	}

	return (
		<>
			<label className="group relative block size-28 cursor-pointer rounded-full has-focus-visible:outline-2 has-focus-visible:outline-foreground has-focus-visible:outline-offset-4">
				<OnboardingPortrait
					className="size-28"
					imageUrl={imageUrl}
					name={name}
				/>
				<span
					aria-hidden
					className="absolute -right-0.5 -bottom-0.5 flex size-10 items-center justify-center rounded-full bg-foreground text-background transition-transform duration-200 [@media(hover:hover)]:group-hover:scale-108"
				>
					<CameraGlyph18 className="size-4.5" />
				</span>
				<input
					accept="image/*"
					aria-label={imageUrl ? "Change photo" : "Add a photo"}
					className="absolute inset-0 size-full cursor-pointer opacity-0"
					onChange={(event) => {
						choose(event.target.files?.[0]);
						// So the same file can be picked again.
						event.target.value = "";
					}}
					type="file"
				/>
			</label>
			{crop ? (
				<ImageCropDialog
					aspect={PROFILE_AVATAR_CROP_ASPECT}
					cropShape="round"
					onCancel={closeCrop}
					onConfirm={confirmCrop}
					open
					src={crop.src}
					title="Position your photo"
				/>
			) : null}
		</>
	);
}
