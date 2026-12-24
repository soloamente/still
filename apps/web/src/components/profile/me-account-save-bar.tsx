"use client";

import { Loader4Glyph18 } from "@still/ui/icons/nucleo-ui/Loader4Glyph18";
import { cn } from "@still/ui/lib/utils";
import {
	AnimatePresence,
	motion,
	useAnimate,
	useReducedMotion,
} from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import {
	type MeAccountBarActions,
	useMeAccountBarActions,
} from "@/components/profile/me-account-bar-actions-context";
import {
	SETTINGS_PILL_CLASS,
	SETTINGS_PRIMARY_PILL_CLASS,
} from "@/components/profile/settings-rows";

const NUDGE_X = [0, -7, 6, -4, 2, 0];

/**
 * Floating Cancel / Save, shown only while typed text or a photo is waiting.
 * On phones it floats over the page; in the Settings dialog it sits inside it.
 */
export function MeAccountSaveBar({
	inDialog = false,
	nudges = 0,
}: {
	inDialog?: boolean;
	/** Goes up each time closing was refused, to point here. */
	nudges?: number;
}) {
	const { actions } = useMeAccountBarActions();
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);

	if (!mounted) return null;
	const bar = (
		<AnimatePresence>
			{actions && (actions.canSave || actions.saving) ? (
				<div
					key="save-bar"
					data-toast-avoid
					className={cn(
						"pointer-events-none inset-x-0 flex justify-center px-4",
						inDialog
							? "absolute bottom-5 z-20"
							: "fixed bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+3.75rem)] z-40 md:bottom-6",
					)}
				>
					<SaveBarPill actions={actions} nudges={nudges} />
				</div>
			) : null}
		</AnimatePresence>
	);
	return inDialog ? bar : createPortal(bar, document.body);
}

function SaveBarPill({
	actions,
	nudges,
}: {
	actions: MeAccountBarActions;
	nudges: number;
}) {
	const reduceMotion = useReducedMotion();
	const [pillRef, animate] = useAnimate<HTMLDivElement>();
	const [nudgesBefore] = useState(nudges);
	const isNudged = nudges > nudgesBefore;

	useEffect(() => {
		if (!isNudged || reduceMotion || !pillRef.current) return;
		// Read `nudges` so every refusal shakes again, not only the first.
		if (nudges > 0) {
			animate(pillRef.current, { x: NUDGE_X }, { duration: 0.36 });
		}
	}, [animate, isNudged, nudges, pillRef, reduceMotion]);

	const hidden = reduceMotion
		? { opacity: 0 }
		: { opacity: 0, y: 24, scale: 0.96 };

	return (
		<motion.section
			aria-label="Unsaved changes"
			initial={hidden}
			animate={{ opacity: 1, y: 0, scale: 1 }}
			exit={hidden}
			transition={
				reduceMotion
					? { duration: 0 }
					: { type: "spring", stiffness: 420, damping: 32 }
			}
		>
			<div
				ref={pillRef}
				className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-[color-mix(in_oklab,var(--background),var(--foreground)_9%)] p-1.5 text-foreground"
			>
				<p className="pr-3 pl-3.5 font-medium text-sm" role="status">
					{isNudged ? "Save or cancel to close" : "Unsaved changes"}
				</p>
				<button
					type="button"
					className={SETTINGS_PILL_CLASS}
					disabled={actions.saving}
					onClick={actions.onCancel}
				>
					Cancel
				</button>
				<button
					type="button"
					className={cn(SETTINGS_PRIMARY_PILL_CLASS, "min-w-20")}
					disabled={actions.saving}
					onClick={() => void actions.onSave()}
				>
					{actions.saving ? (
						<>
							<Loader4Glyph18 aria-hidden className="size-4 animate-spin" />
							<span className="sr-only">Saving</span>
						</>
					) : (
						"Save"
					)}
				</button>
			</div>
		</motion.section>
	);
}
