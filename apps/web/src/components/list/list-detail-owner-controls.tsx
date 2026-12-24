"use client";

import IconPen2Fill from "@still/ui/icons/pen-2-fill";
import { cn } from "@still/ui/lib/utils";
import { Type } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ListCollaboratorInvite } from "@/components/list/list-collaborator-invite";
import { ListCoverPostersDialog } from "@/components/list/list-cover-posters-dialog";
import type { ListCollaboratorSummary } from "@/components/list/list-detail-collaborators-byline";
import { ListDetailCoverPicker } from "@/components/list/list-detail-cover-picker";
import { ListDetailDiscoverabilityNudge } from "@/components/list/list-detail-discoverability-nudge";
import type { ListDetailFilmRow } from "@/components/list/list-detail-films-grid";
import { ListLobbyEditDialog } from "@/components/list/list-lobby-edit-dialog";
import { DetailMotionButtonWrap } from "@/components/movie/detail-motion-pressable";
import { usePatronEntitlements } from "@/components/plans/use-patron-entitlements";
import { DETAIL_CANVAS_ON_CARD_HOVER_CLASS } from "@/lib/detail-action-motion";
import { errorCopy } from "@/lib/error-copy";
import { listWordmarkImageProxyUrl } from "@/lib/list-cover-image";
import { listHasDiscoverabilityDescription } from "@/lib/list-quality";
import { toast } from "@/lib/toast";
import {
	LIST_WORDMARK_ACCEPT,
	uploadListWordmark,
} from "@/lib/upload-list-wordmark";

const OWNER_PILL_CLASSNAME = `inline-flex min-h-10 items-center gap-2 rounded-full bg-background px-4 py-2 font-medium text-foreground text-sm disabled:opacity-60 ${DETAIL_CANVAS_ON_CARD_HOVER_CLASS}`;

/**
 * Owner-only controls displayed in list detail hero.
 * Quick actions (cover, edit) sit above the collaborator panel for clearer hierarchy.
 */
export function ListDetailOwnerControls({
	listId,
	films,
	coverMovieId,
	coverTvId,
	coverImageUrl,
	hasWordmark = false,
	updatedAt,
	initialTitle,
	initialDescription,
	allowEditDetails = true,
	isPublic = true,
	showDiscoverabilityNudge = false,
	collaborators = [],
}: {
	listId: string;
	films: ListDetailFilmRow[];
	coverMovieId: number | null;
	coverTvId: number | null;
	coverImageUrl: string | null;
	/** True when the list already has premium title art. */
	hasWordmark?: boolean;
	updatedAt: string;
	initialTitle: string;
	initialDescription: string | null;
	/** Favorites list: cover only — title/description stay system-managed. */
	allowEditDetails?: boolean;
	isPublic?: boolean;
	showDiscoverabilityNudge?: boolean;
	collaborators?: ListCollaboratorSummary[];
}) {
	const router = useRouter();
	const [editOpen, setEditOpen] = useState(false);
	const [postersOpen, setPostersOpen] = useState(false);
	const [uploadingWordmark, setUploadingWordmark] = useState(false);
	const [wordmarkUrl, setWordmarkUrl] = useState<string | null>(
		hasWordmark ? listWordmarkImageProxyUrl(listId, updatedAt) : null,
	);
	const wordmarkInputRef = useRef<HTMLInputElement>(null);
	const { hasFeature } = usePatronEntitlements();
	const hasListArt = hasFeature("list_covers");

	async function handleWordmarkFile(file: File | undefined) {
		if (!file || uploadingWordmark) return;
		setUploadingWordmark(true);
		try {
			await uploadListWordmark(listId, file);
			setWordmarkUrl(listWordmarkImageProxyUrl(listId, Date.now()));
			toast.success("Title image updated");
			router.refresh();
		} catch (err) {
			toast.error(errorCopy(err, "Couldn't upload title image"));
		} finally {
			setUploadingWordmark(false);
		}
	}
	const needsDescription =
		showDiscoverabilityNudge &&
		isPublic &&
		allowEditDetails &&
		!listHasDiscoverabilityDescription(initialDescription);

	return (
		<div className="flex w-full max-w-md flex-col items-stretch gap-4">
			{needsDescription ? (
				<ListDetailDiscoverabilityNudge
					className="mt-0"
					onEditDetails={() => setEditOpen(true)}
				/>
			) : null}

			{/* Primary owner actions — canvas controls on the list hero card surface. */}
			<div
				className={cn(
					"flex flex-wrap items-center justify-center gap-2",
					allowEditDetails ? "pb-1" : undefined,
				)}
			>
				<ListDetailCoverPicker
					listId={listId}
					films={films}
					coverMovieId={coverMovieId}
					coverTvId={coverTvId}
					coverImageUrl={coverImageUrl}
					updatedAt={updatedAt}
				/>
				<DetailMotionButtonWrap>
					<button
						type="button"
						onClick={() => setPostersOpen(true)}
						className={OWNER_PILL_CLASSNAME}
					>
						Choose posters
					</button>
				</DetailMotionButtonWrap>
				<DetailMotionButtonWrap>
					<button
						type="button"
						disabled={uploadingWordmark}
						onClick={() => {
							if (!hasListArt) {
								toast.error("Title images require Immersed");
								return;
							}
							wordmarkInputRef.current?.click();
						}}
						className={OWNER_PILL_CLASSNAME}
					>
						<Type className="size-[18px] shrink-0 opacity-90" aria-hidden />
						{wordmarkUrl ? "Change title image" : "Title image"}
					</button>
				</DetailMotionButtonWrap>
				<input
					ref={wordmarkInputRef}
					type="file"
					accept={LIST_WORDMARK_ACCEPT}
					className="sr-only"
					tabIndex={-1}
					aria-hidden
					onChange={(event) => {
						const file = event.target.files?.[0];
						event.target.value = "";
						void handleWordmarkFile(file);
					}}
				/>
				<ListCoverPostersDialog
					open={postersOpen}
					onOpenChange={setPostersOpen}
					listId={listId}
					onSaved={() => router.refresh()}
				/>
				{allowEditDetails ? (
					<>
						<DetailMotionButtonWrap>
							<button
								type="button"
								onClick={() => setEditOpen(true)}
								className={`inline-flex min-h-10 items-center gap-2 rounded-full bg-background px-4 py-2 font-medium text-foreground text-sm ${DETAIL_CANVAS_ON_CARD_HOVER_CLASS}`}
							>
								<IconPen2Fill
									size="18px"
									className="shrink-0 opacity-90"
									aria-hidden
								/>
								Edit details
							</button>
						</DetailMotionButtonWrap>
						<ListLobbyEditDialog
							open={editOpen}
							onOpenChange={setEditOpen}
							listId={listId}
							initialTitle={initialTitle}
							initialDescription={initialDescription}
							isPublic={isPublic}
							wordmarkUrl={wordmarkUrl}
							onWordmarkChange={(next) => {
								setWordmarkUrl(next);
								router.refresh();
							}}
							// Refresh server-rendered hero title/description right after save.
							onSaved={() => {
								router.refresh();
							}}
						/>
					</>
				) : null}
			</div>

			{allowEditDetails ? (
				<ListCollaboratorInvite
					listId={listId}
					initialCollaborators={collaborators}
				/>
			) : null}
		</div>
	);
}
