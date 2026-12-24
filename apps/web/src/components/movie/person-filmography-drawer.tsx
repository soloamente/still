"use client";

import { useState } from "react";
import { create } from "zustand";

import { DetailVaulSheet } from "@/components/movie/detail-vaul-sheet";
import {
	PersonFilmographyDrawerLeading,
	PersonFilmographyDrawerTrailing,
} from "@/components/movie/person-filmography-drawer-trailing";
import { PersonFilmographyPanel } from "@/components/movie/person-filmography-panel";
import type { PersonFilmographySeed } from "@/lib/person-filmography";

type Store = {
	isOpen: boolean;
	seed: PersonFilmographySeed | null;
	open: (seed: PersonFilmographySeed) => void;
	close: () => void;
};

export const usePersonFilmography = create<Store>((set) => ({
	isOpen: false,
	seed: null,
	open: (seed) => set({ isOpen: true, seed }),
	close: () => set({ isOpen: false, seed: null }),
}));

/** Global filmography sheet — arc cards and other detail surfaces open here. */
export function PersonFilmographyDrawerRoot() {
	const { isOpen, seed, close } = usePersonFilmography();
	// Panel-reported: whether the name heading is on screen.
	const [nameVisible, setNameVisible] = useState(true);

	return (
		<DetailVaulSheet
			open={isOpen}
			onOpenChange={(next) => {
				if (!next) close();
			}}
			title={seed ? `${seed.name} — filmography` : "Filmography"}
			description={
				seed ? `Films and TV shows featuring ${seed.name}.` : undefined
			}
			handleLeading={
				seed ? (
					<PersonFilmographyDrawerLeading
						name={seed.name}
						profilePath={seed.profilePath}
						visible={!nameVisible}
					/>
				) : null
			}
			handleTrailing={
				seed ? (
					<PersonFilmographyDrawerTrailing
						personId={seed.personId}
						personName={seed.name}
					/>
				) : null
			}
		>
			{seed ? (
				<PersonFilmographyPanel
					seed={seed}
					active={isOpen}
					onNameVisibleChange={setNameVisible}
				/>
			) : null}
		</DetailVaulSheet>
	);
}

/** Open the global filmography sheet from cast/crew arc portraits. */
export function openPersonFilmography(seed: PersonFilmographySeed) {
	usePersonFilmography.getState().open(seed);
}
