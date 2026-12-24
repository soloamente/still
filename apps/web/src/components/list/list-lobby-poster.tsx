"use client";

import {
	RADIAL_TOOLKIT_TOUCH_SURFACE_CLASSNAME,
	type RadialToolkitItem,
	useRadialToolkitAnchor,
} from "@still/ui/components/radial-toolkit";
import IconCloneImageDashedFill from "@still/ui/icons/clone-image-dashed-fill";
import IconGlobePointerFill from "@still/ui/icons/globe-pointer-fill";
import IconHeartFilled from "@still/ui/icons/heart-filled";
import IconLinkFill from "@still/ui/icons/link-fill";
import IconListPlay from "@still/ui/icons/list-play";
import IconLockFill from "@still/ui/icons/lock-fill";
import IconOpenExternalFill from "@still/ui/icons/open-external-fill";
import IconPen2Fill from "@still/ui/icons/pen-2-fill";
import IconTrashXmarkFill from "@still/ui/icons/trash-xmark-fill";
import { cn } from "@still/ui/lib/utils";
import { Type } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { ListCoverPostersDialog } from "@/components/list/list-cover-posters-dialog";
import { ListLobbyDeleteConfirmDialog } from "@/components/list/list-lobby-delete-confirm-dialog";
import { ListLobbyEditDialog } from "@/components/list/list-lobby-edit-dialog";
import { ListShelfCardFace } from "@/components/list/list-shelf-card-face";
import { DevelopingImage } from "@/components/media/developing-image";
import { PosterSampledScrim } from "@/components/movie/poster-sampled-scrim";
import { usePatronEntitlements } from "@/components/plans/use-patron-entitlements";
import { SenseRadialToolkit } from "@/components/ui/sense-radial-toolkit";
import { api } from "@/lib/api";
import { cataloguePosterHoverShellClassName } from "@/lib/catalogue-poster-hover";
import { errorCopy } from "@/lib/error-copy";
import {
	isListCoverProxySrc,
	listWordmarkImageProxyUrl,
} from "@/lib/list-cover-image";
import { listShareCopiedToastMessage } from "@/lib/list-share-toast";
import type { ListLobbySeed } from "@/lib/lists-lobby-order";
import {
	isTmdbCdnUrl,
	tmdbCorsSrc,
	tmdbCrossOrigin,
} from "@/lib/tmdb-poster-url";
import { toast } from "@/lib/toast";
import {
	LIST_WORDMARK_ACCEPT,
	uploadListWordmark,
} from "@/lib/upload-list-wordmark";

/**
 * One list in the home-style poster wall — same hover lift as `MoviePoster` lobby cells.
 */
export function ListLobbyPoster({
	list,
	priority = false,
	className,
	frameClassName,
	layout = "poster",
	showCurator = false,
}: {
	list: ListLobbySeed;
	priority?: boolean;
	className?: string;
	frameClassName?: string;
	/**
	 * `poster` — one 2:3 cover with the title on its scrim (Community, poster walls).
	 * `shelf` — wide card with a faded cover rail and the title below (`/lists`, Saved).
	 */
	layout?: "poster" | "shelf";
	/**
	 * Community shelf: curator portrait, name + @handle under the card, and visitor-only
	 * actions (open, copy link) — the lists there are usually someone else's.
	 */
	showCurator?: boolean;
}) {
	const router = useRouter();
	const { hasFeature } = usePatronEntitlements();
	const hasListCovers = hasFeature("list_covers");
	const wordmarkInputId = useId();
	const wordmarkInputRef = useRef<HTMLInputElement>(null);
	const {
		open,
		anchor,
		onContextMenu,
		onPointerDown,
		onKeyDown,
		onOpenChange,
	} = useRadialToolkitAnchor();
	const [deleting, setDeleting] = useState(false);
	const [togglingPrivacy, setTogglingPrivacy] = useState(false);
	const [uploadingWordmark, setUploadingWordmark] = useState(false);
	const [postersOpen, setPostersOpen] = useState(false);
	/** Picks from the poster dialog until the RSC refresh lands (`[]` = recent titles). */
	const [railOverride, setRailOverride] = useState<string[] | null>(null);
	const [editOpen, setEditOpen] = useState(false);
	const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
	const [displayTitle, setDisplayTitle] = useState(list.title);
	const [displayDescription, setDisplayDescription] = useState(
		list.description ?? "",
	);
	const [displayPosterUrl, setDisplayPosterUrl] = useState(list.poster_url);
	const [isPublic, setIsPublic] = useState(list.isPublic);
	const [displayWordmarkUrl, setDisplayWordmarkUrl] = useState(
		list.wordmark_url ?? null,
	);

	useEffect(() => {
		setDisplayTitle(list.title);
		setDisplayDescription(list.description ?? "");
		setDisplayPosterUrl(list.poster_url);
		setIsPublic(list.isPublic);
	}, [list.title, list.description, list.poster_url, list.isPublic]);

	const imageSizes =
		"(max-width: 640px) 38vw, (max-width: 1024px) 28vw, (max-width: 1536px) 220px, 260px";

	const listHref = `/lists/${list.id}`;
	const isFavoritesList = list.systemKind === "favorites";
	const isSharedList = list.listRole === "collaborator";

	const isShelf = layout === "shelf";
	const shellClassName = isShelf
		? cn(
				"group/shelf block min-w-0 rounded-[2rem] outline-none transition-transform duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none",
				"focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
				className,
			)
		: cn(cataloguePosterHoverShellClassName("catalogue"), className);
	/** Fresh poster picks lead the rail until the RSC refresh lands. */
	const railPosterUrls = useMemo(() => {
		const base = list.rail_poster_urls ?? [];
		if (railOverride === null) return base;
		// Saving picks clears an uploaded cover server-side.
		const titles = base.filter((url) => !isListCoverProxySrc(url));
		return [
			...railOverride,
			...titles.filter((url) => !railOverride.includes(url)),
		].slice(0, 4);
	}, [list.rail_poster_urls, railOverride]);

	useEffect(() => {
		setRailOverride(null);
	}, [list.rail_poster_urls]);

	const frameShellClassName = cn(
		"poster-art relative aspect-[2/3] w-full overflow-hidden border-0 bg-card transition-colors duration-200 ease-out",
		frameClassName ? null : "rounded-md",
		frameClassName,
	);

	const metaLine = `${list.itemsCount} ${list.itemsCount === 1 ? "title" : "titles"}`;
	const likesLine = `${list.likesCount} ${list.likesCount === 1 ? "like" : "likes"}`;

	const handleCopyLink = useCallback(async () => {
		const href =
			typeof window !== "undefined"
				? `${window.location.origin}${listHref}`
				: listHref;
		try {
			await navigator.clipboard.writeText(href);
			toast.success(listShareCopiedToastMessage(list.title));
			onOpenChange(false);
		} catch {
			toast.error("Couldn't copy link");
		}
	}, [listHref, list.title, onOpenChange]);

	const handleTogglePrivacy = useCallback(
		async function run() {
			if (isFavoritesList || togglingPrivacy) return;
			const next = !isPublic;
			setTogglingPrivacy(true);
			try {
				const res = await api.api
					.lists({ id: list.id })
					.patch({ isPublic: next });
				if (res.error) {
					toast.failed("Couldn't update visibility", () => run());
					return;
				}
				setIsPublic(next);
				toast.success(next ? "List is now public" : "List is now private");
				onOpenChange(false);
				router.refresh();
			} catch {
				toast.failed("Couldn't update visibility", () => run());
			} finally {
				setTogglingPrivacy(false);
			}
		},
		[isFavoritesList, isPublic, list.id, onOpenChange, router, togglingPrivacy],
	);

	const handleDeleteList = useCallback(
		async function run() {
			if (isFavoritesList || deleting) return;
			setDeleting(true);
			try {
				const res = await api.api.lists({ id: list.id }).delete();
				if (res.error) {
					toast.failed("Couldn't delete list", () => run());
					return;
				}
				toast.success("List deleted");
				setDeleteConfirmOpen(false);
				onOpenChange(false);
				router.refresh();
			} catch {
				toast.failed("Couldn't delete list", () => run());
			} finally {
				setDeleting(false);
			}
		},
		[deleting, isFavoritesList, list.id, onOpenChange, router],
	);

	const handleWordmarkFile = useCallback(
		async (file: File | undefined) => {
			if (!file || uploadingWordmark) return;
			if (!hasListCovers) {
				toast.error("Title images require Immersed");
				return;
			}
			setUploadingWordmark(true);
			try {
				await uploadListWordmark(list.id, file);
				// Fresh cache key so the proxy URL busts an earlier upload.
				setDisplayWordmarkUrl(listWordmarkImageProxyUrl(list.id, Date.now()));
				toast.success("Title image updated");
				router.refresh();
			} catch (err) {
				toast.error(errorCopy(err, "Couldn't upload title image"));
			} finally {
				setUploadingWordmark(false);
				if (wordmarkInputRef.current) wordmarkInputRef.current.value = "";
			}
		},
		[hasListCovers, list.id, router, uploadingWordmark],
	);

	const openWordmarkFilePicker = useCallback(() => {
		onOpenChange(false);
		if (!hasListCovers) {
			toast.error("Title images require Immersed");
			return;
		}
		// Defer so the radial overlay unmounts before the native file dialog opens.
		window.requestAnimationFrame(() => {
			wordmarkInputRef.current?.click();
		});
	}, [hasListCovers, onOpenChange]);

	const radialItems = useMemo((): RadialToolkitItem[] => {
		const items: RadialToolkitItem[] = [
			{
				id: "open",
				label: "Open list",
				shortcut: "O",
				icon: <IconOpenExternalFill className="opacity-90" aria-hidden />,
				onSelect: () => {
					onOpenChange(false);
					router.push(listHref);
				},
			},
			{
				id: "copy",
				label: "Copy link",
				shortcut: "C",
				icon: <IconLinkFill className="opacity-90" aria-hidden />,
				onSelect: () => void handleCopyLink(),
			},
		];

		if (showCurator) return items;

		if (!isSharedList) {
			items.push(
				{
					id: "cover",
					label: "Choose posters",
					shortcut: "V",
					icon: <IconCloneImageDashedFill className="opacity-90" aria-hidden />,
					onSelect: () => {
						onOpenChange(false);
						setPostersOpen(true);
					},
				},
				{
					id: "wordmark",
					label: "Title image",
					shortcut: "T",
					disabled: uploadingWordmark,
					icon: <Type className="opacity-90" aria-hidden />,
					onSelect: openWordmarkFilePicker,
				},
			);
		}

		if (!isFavoritesList && !isSharedList) {
			items.push(
				{
					id: "edit",
					label: "Edit list",
					shortcut: "E",
					icon: <IconPen2Fill className="opacity-90" aria-hidden />,
					onSelect: () => {
						onOpenChange(false);
						setEditOpen(true);
					},
				},
				{
					id: "privacy",
					label: isPublic ? "Make private" : "Make public",
					shortcut: "P",
					disabled: togglingPrivacy,
					icon: isPublic ? (
						<IconLockFill className="opacity-90" aria-hidden />
					) : (
						<IconGlobePointerFill className="opacity-90" aria-hidden />
					),
					onSelect: () => {
						void handleTogglePrivacy();
					},
				},
				{
					id: "delete",
					label: "Delete list",
					shortcut: "D",
					variant: "destructive",
					disabled: deleting,
					icon: <IconTrashXmarkFill className="opacity-90" aria-hidden />,
					onSelect: () => {
						onOpenChange(false);
						setDeleteConfirmOpen(true);
					},
				},
			);
		}

		return items;
	}, [
		deleting,
		handleCopyLink,
		handleTogglePrivacy,
		isFavoritesList,
		isSharedList,
		isPublic,
		listHref,
		onOpenChange,
		openWordmarkFilePicker,
		router,
		showCurator,
		togglingPrivacy,
		uploadingWordmark,
	]);

	return (
		<>
			<Link
				href={listHref}
				className={cn(shellClassName, RADIAL_TOOLKIT_TOUCH_SURFACE_CLASSNAME)}
				aria-label={`${displayTitle} — ${metaLine}, ${likesLine}`}
				aria-keyshortcuts="Shift+F10 ContextMenu"
				onContextMenu={onContextMenu}
				onPointerDown={onPointerDown}
				onKeyDown={onKeyDown}
			>
				{isShelf ? (
					<ListShelfCardFace
						title={displayTitle}
						wordmarkUrl={displayWordmarkUrl}
						metaLine={metaLine}
						railPosterUrls={railPosterUrls}
						likesCount={list.likesCount}
						isPublic={isPublic}
						isSharedList={isSharedList}
						ownerHandle={list.ownerHandle}
						priority={priority}
						byline={
							showCurator && list.ownerHandle
								? {
										handle: list.ownerHandle,
										name: list.ownerDisplayName ?? list.ownerHandle,
										avatarUrl: list.ownerImage,
									}
								: undefined
						}
					/>
				) : (
					<div className={frameShellClassName}>
						{displayPosterUrl ? (
							<DevelopingImage
								src={tmdbCorsSrc(displayPosterUrl)}
								alt=""
								sizes={imageSizes}
								className="object-cover"
								priority={priority}
								unoptimized={
									isListCoverProxySrc(displayPosterUrl) ||
									isTmdbCdnUrl(displayPosterUrl)
								}
								crossOrigin={tmdbCrossOrigin(displayPosterUrl)}
							/>
						) : (
							<div className="grid size-full place-items-center p-3">
								<span className="grid size-11 shrink-0 place-items-center rounded-full bg-background text-desert-orange">
									<IconListPlay className="block size-4 shrink-0" aria-hidden />
								</span>
							</div>
						)}
						{/* Likes pill — top-right only; bottom scrim is title + meta (no duplicate heart row). */}
						{list.likesCount > 0 ? (
							<span className="pointer-events-none absolute top-3 right-3 z-10 inline-flex min-h-6 items-center gap-1 rounded-full bg-card px-2 py-1 font-medium text-foreground text-xs tabular-nums">
								<IconHeartFilled
									className="size-2.5 shrink-0 text-desert-orange"
									aria-hidden
								/>
								{list.likesCount}
							</span>
						) : null}
						{displayPosterUrl ? (
							<PosterSampledScrim
								hideOnHover={false}
								posterUrl={displayPosterUrl}
							>
								<ListLobbyPosterCaption
									title={displayTitle}
									metaLine={metaLine}
									isSharedList={isSharedList}
									isPublic={isPublic}
									ownerHandle={list.ownerHandle}
									onPhoto
								/>
							</PosterSampledScrim>
						) : (
							<div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 bg-linear-to-t from-card/95 via-card/55 to-transparent px-3 pt-8 pb-4 text-center sm:px-4">
								<ListLobbyPosterCaption
									title={displayTitle}
									metaLine={metaLine}
									isSharedList={isSharedList}
									isPublic={isPublic}
									ownerHandle={list.ownerHandle}
								/>
							</div>
						)}
					</div>
				)}
			</Link>

			<input
				ref={wordmarkInputRef}
				id={wordmarkInputId}
				type="file"
				accept={LIST_WORDMARK_ACCEPT}
				className="sr-only"
				tabIndex={-1}
				aria-hidden
				onChange={(event) => {
					const file = event.target.files?.[0];
					void handleWordmarkFile(file);
				}}
			/>

			<SenseRadialToolkit
				open={open}
				anchor={anchor}
				onOpenChange={onOpenChange}
				items={radialItems}
				title={`Actions for ${displayTitle}`}
			/>

			{!isFavoritesList ? (
				<>
					<ListLobbyEditDialog
						open={editOpen}
						onOpenChange={setEditOpen}
						listId={list.id}
						initialTitle={displayTitle}
						initialDescription={displayDescription}
						onSaved={({ title, description }) => {
							setDisplayTitle(title);
							setDisplayDescription(description);
							router.refresh();
						}}
						{...(isSharedList
							? {}
							: {
									wordmarkUrl: displayWordmarkUrl,
									onWordmarkChange: (next: string | null) => {
										setDisplayWordmarkUrl(next);
										router.refresh();
									},
								})}
					/>
					<ListCoverPostersDialog
						open={postersOpen}
						onOpenChange={setPostersOpen}
						listId={list.id}
						onSaved={(posterUrls) => {
							setRailOverride(posterUrls);
							router.refresh();
						}}
					/>
					<ListLobbyDeleteConfirmDialog
						open={deleteConfirmOpen}
						listTitle={displayTitle}
						deleting={deleting}
						onCancel={() => setDeleteConfirmOpen(false)}
						onConfirm={() => void handleDeleteList()}
					/>
				</>
			) : null}
		</>
	);
}

/** Title and count on the cover. Photo covers use the white caption on the sampled fade. */
function ListLobbyPosterCaption({
	title,
	metaLine,
	isSharedList,
	isPublic,
	ownerHandle,
	onPhoto = false,
}: {
	title: string;
	metaLine: string;
	isSharedList: boolean;
	isPublic: boolean;
	ownerHandle?: string | null;
	onPhoto?: boolean;
}) {
	return (
		<div className="flex w-full flex-col items-center gap-2">
			<p
				className={cn(
					"line-clamp-2 max-w-[92%] text-xs leading-snug sm:text-sm",
					onPhoto
						? "font-semibold text-white drop-shadow-sm"
						: "font-medium text-foreground",
				)}
			>
				{title}
			</p>
			<p
				className={cn(
					"flex max-w-full flex-wrap items-center justify-center gap-2 text-xs tabular-nums",
					onPhoto ? "text-white/75" : "text-muted-foreground",
				)}
			>
				<span>{metaLine}</span>
				{isSharedList ? (
					<span className="inline-flex items-center gap-1 rounded-full bg-background px-2 py-0.5 font-medium text-foreground">
						Shared
					</span>
				) : null}
				{!isPublic && !isSharedList ? (
					<span className="inline-flex items-center gap-1 rounded-full bg-background px-2 py-0.5 font-medium text-foreground">
						<IconLockFill className="size-3" aria-hidden />
						Private
					</span>
				) : null}
				{isSharedList && ownerHandle ? (
					<span className="truncate">@{ownerHandle}</span>
				) : null}
			</p>
		</div>
	);
}
