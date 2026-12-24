"use client";

import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import { useState } from "react";

import { LANDING_PROFILE } from "@/app/_marketing/landing-content";
import { LANDING_FOCUS_CLASS } from "@/app/_marketing/landing-section";
import { AvatarAura } from "@/components/profile/avatar-aura/avatar-aura";
import {
	PROFILE_ACCENT_PRESETS,
	type ProfileAccentId,
} from "@/lib/profile-appearance";

const ACCENTS = Object.entries(PROFILE_ACCENT_PRESETS) as [
	ProfileAccentId,
	{ label: string; hex: string },
][];

/** A profile that takes whichever color you press. */
export function PricingProfileTry() {
	const [accentId, setAccentId] = useState<ProfileAccentId>("lagoon");
	const { person, scenes } = LANDING_PROFILE;
	const accent = PROFILE_ACCENT_PRESETS[accentId].hex;

	return (
		<div>
			<div
				className="overflow-clip rounded-3xl pb-7 text-center transition-[background-color] duration-300 motion-reduce:transition-none"
				style={{
					backgroundColor: `color-mix(in oklab, ${accent} 34%, #1c1c1c)`,
				}}
			>
				<div className="relative aspect-[2.6]">
					<Image
						src={scenes.tv.widePicture}
						alt=""
						fill
						sizes="(min-width: 1024px) 40vw, 92vw"
						className="object-cover"
					/>
				</div>
				<div className="relative mx-auto -mt-14 size-28">
					<AvatarAura planTier="immersed">
						<span className="relative block size-full overflow-hidden rounded-full bg-card">
							<Image
								src={person.portrait}
								alt=""
								fill
								sizes="112px"
								className="object-cover"
							/>
						</span>
					</AvatarAura>
				</div>
				<p className="mt-4 font-semibold text-2xl tracking-tight">
					{person.name}
				</p>
				<p className="text-base text-foreground/80">{person.handle}</p>
				<p className="mx-auto mt-3 max-w-[34ch] text-balance px-5 text-base">
					Taste centers on science fiction, but drama and animation stay in
					rotation.
				</p>
			</div>
			<fieldset className="mt-4">
				<legend className="sr-only">Try a profile color</legend>
				<div className="flex flex-wrap justify-center gap-x-1 sm:justify-between">
					{ACCENTS.map(([id, { label, hex }]) => (
						<button
							key={id}
							type="button"
							aria-label={label}
							aria-pressed={id === accentId}
							onClick={() => setAccentId(id)}
							className={cn(
								"group grid size-11 cursor-pointer place-items-center rounded-full",
								LANDING_FOCUS_CLASS,
							)}
						>
							<span
								aria-hidden
								className="grid size-8 place-items-center rounded-full transition-[scale] duration-150 group-active:scale-90 motion-reduce:transition-none"
								style={{ backgroundColor: hex }}
							>
								<span
									className={cn(
										"size-2.5 rounded-full bg-white transition-[scale,opacity] duration-150 motion-reduce:transition-none",
										id === accentId ? "scale-100" : "scale-50 opacity-0",
									)}
								/>
							</span>
						</button>
					))}
				</div>
			</fieldset>
		</div>
	);
}
