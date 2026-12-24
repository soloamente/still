"use client";

import { CloudUploadGlyph18 } from "@still/ui/icons/nucleo-ui/CloudUploadGlyph18";
import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ImageCropDialog } from "@/components/profile/image-crop-dialog";
import { useMeAccountSession } from "@/components/profile/me-account-session-context";
import { MeSecondaryButton } from "@/components/profile/me-secondary-button";
import { cropGifToFile } from "@/lib/crop-gif";
import { cropImageToFile } from "@/lib/crop-image";
import { errorCopy } from "@/lib/error-copy";
import { profilePatronAvatarImageUrl } from "@/lib/profile-avatar";
import { profileBannerImageUrl } from "@/lib/profile-banner";
import {
	assertAnimatedGifUploadAllowed,
	isAnimatedGifUpload,
} from "@/lib/profile-media";
import {
	assertProfileMediaUploadSize,
	profileMediaCacheKey,
} from "@/lib/profile-media-cache-key";
import {
	PROFILE_AVATAR_CROP_ASPECT,
	PROFILE_AVATAR_CROP_MAX_PX,
	PROFILE_PORTRAIT_EMPTY_SHELL_CLASSNAME,
	PROFILE_PORTRAIT_FILLED_SHELL_CLASSNAME,
	PROFILE_PORTRAIT_SHELL_CLASSNAME,
} from "@/lib/profile-portrait-shell";
import { tmdbCorsSrc, tmdbCrossOrigin } from "@/lib/tmdb-poster-url";
import { toast } from "@/lib/toast";

/** Placeholder banner wash when no image — matches `ProfilePatronHeader` default. */
const PROFILE_BANNER_PLACEHOLDER_ACCENT = "#c45c26";

type ProfileMediaCustomizerProps = {
	handle: string;
	bannerUrl: string | null;
	hasAvatar: boolean;
	/** Shows Pro GIF upload helper when the patron has Sense Pro. */
	isPro?: boolean;
	/** Disables pickers while the settings form is saving. */
	disabled?: boolean;
	/** Name and details under the portrait, as visitors see them. */
	children?: ReactNode;
};

/**
 * Banner + portrait pickers for Settings → Profile.
 * Staged files live in `MeAccountSession` until Save runs.
 */
export function ProfileMediaCustomizer({
	handle,
	bannerUrl: initialBannerUrl,
	hasAvatar: initialHasAvatar,
	isPro = false,
	disabled = false,
	children,
}: ProfileMediaCustomizerProps) {
	const {
		pendingBanner,
		pendingAvatar,
		setPendingBanner,
		setPendingAvatar,
		syncCustomizationDirty,
	} = useMeAccountSession();

	const [bannerUrl, setBannerUrl] = useState(initialBannerUrl ?? "");
	const [bannerRevision, setBannerRevision] = useState(0);
	const [avatarRevision, setAvatarRevision] = useState(0);
	const [hasAvatar, setHasAvatar] = useState(initialHasAvatar);
	const bannerFileRef = useRef<HTMLInputElement>(null);
	const avatarFileRef = useRef<HTMLInputElement>(null);

	// Locked crop aspects (width / height) — must match the display slots.
	const BANNER_ASPECT = 3 / 1;

	const [cropState, setCropState] = useState<{
		src: string;
		target: "banner" | "avatar";
		isGif: boolean;
	} | null>(null);

	const hasBanner = Boolean(bannerUrl?.trim());
	const bannerSrc =
		handle && hasBanner
			? profileBannerImageUrl(
					handle,
					profileMediaCacheKey(bannerUrl) ?? bannerRevision,
				)
			: null;

	const mediaDirty = Boolean(pendingBanner || pendingAvatar);

	// Re-sync when RSC refetches after save (router.refresh).
	useEffect(() => {
		setBannerUrl(initialBannerUrl ?? "");
		setHasAvatar(initialHasAvatar);
		setBannerRevision((r) => r + 1);
		setAvatarRevision((r) => r + 1);
	}, [initialBannerUrl, initialHasAvatar]);

	const onPickBannerFile = useCallback(
		(file: File) => {
			try {
				assertProfileMediaUploadSize(file);
				assertAnimatedGifUploadAllowed(file, isPro);
			} catch (err) {
				toast.error(errorCopy(err, "File too large"));
				return;
			}
			setCropState({
				src: URL.createObjectURL(file),
				target: "banner",
				isGif: isAnimatedGifUpload(file),
			});
		},
		[isPro],
	);

	const onPickAvatarFile = useCallback(
		(file: File) => {
			try {
				assertProfileMediaUploadSize(file);
				assertAnimatedGifUploadAllowed(file, isPro);
			} catch (err) {
				toast.error(errorCopy(err, "File too large"));
				return;
			}
			setCropState({
				src: URL.createObjectURL(file),
				target: "avatar",
				isGif: isAnimatedGifUpload(file),
			});
		},
		[isPro],
	);

	const closeCrop = useCallback(() => {
		setCropState((prev) => {
			if (prev) URL.revokeObjectURL(prev.src);
			return null;
		});
	}, []);

	const onCropConfirm = useCallback(
		async (areaPixels: {
			x: number;
			y: number;
			width: number;
			height: number;
		}) => {
			if (!cropState) return;
			const isBanner = cropState.target === "banner";
			const isGif = cropState.isGif;
			try {
				const cropped = isGif
					? await cropGifToFile(cropState.src, areaPixels, {
							maxWidth: isBanner ? 1600 : PROFILE_AVATAR_CROP_MAX_PX.width,
							maxHeight: isBanner ? 533 : PROFILE_AVATAR_CROP_MAX_PX.height,
							fileName: isBanner ? "banner.gif" : "avatar.gif",
						})
					: await cropImageToFile(cropState.src, areaPixels, {
							maxWidth: isBanner ? 1600 : PROFILE_AVATAR_CROP_MAX_PX.width,
							maxHeight: isBanner ? 533 : PROFILE_AVATAR_CROP_MAX_PX.height,
							fileName: isBanner ? "banner.webp" : "avatar.webp",
							quality: 0.9,
						});
				assertProfileMediaUploadSize(cropped);
				const previewUrl = URL.createObjectURL(cropped);
				if (isBanner) {
					setPendingBanner({ file: cropped, previewUrl });
				} else {
					setPendingAvatar({ file: cropped, previewUrl });
				}
			} catch (err) {
				toast.error(errorCopy(err, "Couldn't process image"));
			} finally {
				closeCrop();
			}
		},
		[cropState, setPendingBanner, setPendingAvatar, closeCrop],
	);

	// Stream committed portrait when not editing a pending pick.
	const committedPortraitSrc =
		hasAvatar && handle
			? profilePatronAvatarImageUrl(handle, avatarRevision)
			: null;

	const portraitSrc = pendingAvatar?.previewUrl ?? committedPortraitSrc;

	// Replacing an existing avatar keeps `initialHasAvatar` true, so the RSC
	// refetch on save won't bump the cache key via the effect above. Bump it when
	// a staged avatar is cleared (i.e. just uploaded) so the committed portrait
	// reloads in place instead of showing the cached old image.
	const hadPendingAvatarRef = useRef(false);
	useEffect(() => {
		if (hadPendingAvatarRef.current && !pendingAvatar) {
			setAvatarRevision((r) => r + 1);
		}
		hadPendingAvatarRef.current = Boolean(pendingAvatar);
	}, [pendingAvatar]);

	useEffect(() => {
		syncCustomizationDirty(mediaDirty);
	}, [mediaDirty, syncCustomizationDirty]);

	return (
		<header className="relative shrink-0">
			{/*
			 * Portrait straddles the banner (`-mt-14`) on purpose. Keep this
			 * header in-flow so the Identity form never slides under the media.
			 */}
			<div className="relative aspect-[3/1] w-full overflow-hidden rounded-mobbin-3xl bg-background">
				{pendingBanner ? (
					// biome-ignore lint/performance/noImgElement: local file preview before save
					<img
						src={tmdbCorsSrc(pendingBanner.previewUrl)}
						crossOrigin={tmdbCrossOrigin(pendingBanner.previewUrl)}
						alt=""
						className="absolute inset-0 size-full object-cover"
					/>
				) : bannerSrc ? (
					<Image
						key={bannerSrc}
						src={tmdbCorsSrc(bannerSrc)}
						crossOrigin={tmdbCrossOrigin(bannerSrc)}
						alt=""
						fill
						unoptimized
						className="object-cover"
						sizes="(max-width: 1280px) 100vw, 1200px"
						priority
					/>
				) : (
					<div
						className="size-full"
						style={{
							background: `linear-gradient(120deg, ${PROFILE_BANNER_PLACEHOLDER_ACCENT}44, transparent 55%), var(--surface-card-base, var(--card))`,
						}}
						aria-hidden
					/>
				)}
				<div
					className="pointer-events-none absolute inset-0 bg-gradient-to-t from-card/90 via-card/20 to-transparent"
					aria-hidden
				/>
				<div className="absolute top-3 right-3 sm:top-4 sm:right-4">
					<MeSecondaryButton
						type="button"
						onClick={() => bannerFileRef.current?.click()}
						disabled={disabled}
						className={cn(
							"bg-card/95 text-foreground backdrop-blur-sm",
							"[@media(hover:hover)]:hover:bg-card! [@media(hover:hover)]:hover:text-foreground",
						)}
					>
						<CloudUploadGlyph18 className="size-4" aria-hidden />
						Choose banner
					</MeSecondaryButton>
				</div>
			</div>

			<div className="relative mx-auto -mt-14 max-w-md px-2 text-center sm:-mt-16 sm:px-4">
				<div className="mx-auto mb-4 flex justify-center">
					<button
						type="button"
						className={cn(
							"group relative",
							PROFILE_PORTRAIT_SHELL_CLASSNAME,
							portraitSrc
								? PROFILE_PORTRAIT_FILLED_SHELL_CLASSNAME
								: PROFILE_PORTRAIT_EMPTY_SHELL_CLASSNAME,
							"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
							"disabled:pointer-events-none disabled:opacity-50",
						)}
						onClick={() => avatarFileRef.current?.click()}
						disabled={disabled}
						aria-label={
							portraitSrc ? "Change profile photo" : "Add profile photo"
						}
					>
						{portraitSrc ? (
							// biome-ignore lint/performance/noImgElement: blob preview or streamed avatar
							<img
								src={tmdbCorsSrc(portraitSrc)}
								crossOrigin={tmdbCrossOrigin(portraitSrc)}
								alt=""
								className="relative z-0 size-full object-cover"
							/>
						) : (
							// Raised card tile — must read as tappable on `bg-background` settings panels.
							<span className="relative z-0 flex size-full flex-col items-center justify-center gap-1.5 px-2 text-center">
								<CloudUploadGlyph18
									className="size-5 shrink-0 text-muted-foreground"
									aria-hidden
								/>
								<span className="font-medium text-foreground text-xs">
									Add photo
								</span>
							</span>
						)}
						{portraitSrc ? (
							<span
								className={cn(
									"pointer-events-none absolute inset-0 z-10 flex items-end justify-center bg-gradient-to-t from-card/80 via-transparent to-transparent pb-2 transition-opacity duration-200 ease-out",
									"opacity-0 [@media(hover:hover)]:group-hover:opacity-100",
								)}
								aria-hidden
							>
								<span className="rounded-full bg-background/90 px-2.5 py-1 font-medium text-foreground text-xs">
									Edit
								</span>
							</span>
						) : null}
					</button>
				</div>

				{children}
				{isPro ? (
					<p className="mt-3 text-balance text-muted-foreground text-xs">
						Your plan includes animated GIFs for both photos.
					</p>
				) : null}
			</div>

			<input
				ref={bannerFileRef}
				type="file"
				accept="image/*"
				hidden
				onChange={(e) => {
					const file = e.target.files?.[0];
					if (file) onPickBannerFile(file);
					e.target.value = "";
				}}
			/>
			<input
				ref={avatarFileRef}
				type="file"
				accept="image/*"
				hidden
				onChange={(e) => {
					const file = e.target.files?.[0];
					if (file) onPickAvatarFile(file);
					e.target.value = "";
				}}
			/>
			{cropState ? (
				<ImageCropDialog
					open
					src={cropState.src}
					aspect={
						cropState.target === "banner"
							? BANNER_ASPECT
							: PROFILE_AVATAR_CROP_ASPECT
					}
					cropShape={cropState.target === "avatar" ? "round" : "rect"}
					title={
						cropState.target === "banner"
							? "Position your banner"
							: "Position your photo"
					}
					onCancel={closeCrop}
					onConfirm={onCropConfirm}
				/>
			) : null}
		</header>
	);
}
