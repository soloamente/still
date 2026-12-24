"use client";

import { create } from "zustand";

export type PreviewTrack = {
	/** Empty for a song Cider went on to by itself. */
	songId: string;
	title: string;
	artistName: string;
	coverUrl: string | null;
	albumId: string | null;
	lengthMs: number | null;
	/** Null when Cider plays the whole song. */
	previewUrl: string | null;
	/** The song on Apple Music: a preview is only allowed beside a link to it. */
	appleUrl: string | null;
};

type PlayerState = {
	/** `preview` is a 30-second clip here, `cider` the whole song over there. */
	source: "preview" | "cider";
	queue: PreviewTrack[];
	index: number;
	/** `loading` covers both finding the song and buffering it. */
	status: "idle" | "loading" | "playing" | "paused";
	/** What was asked for, so its button can show it is busy: an album or song id. */
	pendingId: string | null;
	/** The heart in Cider. Null for a clip. */
	isFavorite: boolean | null;
};

const IDLE: PlayerState = {
	source: "preview",
	queue: [],
	index: 0,
	status: "idle",
	pendingId: null,
	isFavorite: null,
};

export const usePreviewPlayer = create<PlayerState>(() => IDLE);

export const clearPlayer = () => usePreviewPlayer.setState(IDLE);
