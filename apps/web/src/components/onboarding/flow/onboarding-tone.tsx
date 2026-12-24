"use client";

import { AnimatePresence, motion } from "motion/react";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";

import { heroCardTone } from "@/lib/hero-card-tone";
import { useSearchDialogPeoplePortraitScrimColor } from "@/lib/use-search-dialog-people-portrait-scrim-color";

const SetToneContext = createContext<(posterUrl: string | null) => void>(
	() => {},
);

/** Fills the page with the colour of the artwork a step puts forward. */
export function OnboardingToneProvider({ children }: { children: ReactNode }) {
	const [posterUrl, setPosterUrl] = useState<string | null>(null);
	const tone = heroCardTone(useSearchDialogPeoplePortraitScrimColor(posterUrl));
	return (
		<SetToneContext value={setPosterUrl}>
			<div
				aria-hidden
				className="pointer-events-none fixed inset-0 overflow-hidden"
			>
				<AnimatePresence>
					{tone ? (
						<motion.div
							animate={{ opacity: 1 }}
							className="absolute inset-0"
							exit={{ opacity: 0 }}
							initial={{ opacity: 0 }}
							key={tone}
							transition={{ duration: 0.6, ease: "easeOut" }}
						>
							{/* Dark colour under dark text on the light theme: keep it faint there. */}
							<div
								className="absolute inset-0 [html.theme-lobby-light_&]:opacity-25"
								style={{
									background: `linear-gradient(to bottom, ${tone}, transparent 85%)`,
								}}
							/>
						</motion.div>
					) : null}
				</AnimatePresence>
			</div>
			{children}
		</SetToneContext>
	);
}

/** Tints the page while the calling step is open. */
export function useOnboardingTone(posterUrl: string | null) {
	const setPosterUrl = useContext(SetToneContext);
	useEffect(() => {
		setPosterUrl(posterUrl);
	}, [posterUrl, setPosterUrl]);
	useEffect(() => () => setPosterUrl(null), [setPosterUrl]);
}
