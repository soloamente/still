"use client";

import { cn } from "@still/ui/lib/utils";
import Image from "next/image";
import { useState } from "react";

import { landingCoverUrl } from "@/app/_marketing/landing-cover";
import { LANDING_FOCUS_CLASS } from "@/app/_marketing/landing-section";
import {
	APP_THEME_CLASS_EMBER,
	APP_THEME_LIST,
	APP_THEMES,
	type AppThemeClass,
	appThemeTierLabel,
	isAppThemeLight,
} from "@/lib/app-themes";

import { YEAR_EXAMPLE } from "./pricing-showcase-content";

/** Press a theme and a small Sense takes its colors. */
export function PricingThemeTry() {
	const [themeId, setThemeId] = useState<AppThemeClass>(APP_THEME_CLASS_EMBER);
	const theme = APP_THEMES[themeId];
	const isLight = isAppThemeLight(themeId);

	return (
		<div>
			<div
				aria-hidden
				className={cn(
					"rounded-3xl p-4 transition-[background-color,color] duration-300 motion-reduce:transition-none sm:p-5",
					isLight ? "text-[#1c1c1c]" : "text-white",
				)}
				style={{ backgroundColor: theme.preview.canvas }}
			>
				<div
					className="rounded-2xl p-4 transition-[background-color] duration-300 motion-reduce:transition-none sm:p-5"
					style={{ backgroundColor: theme.preview.raised }}
				>
					<div className="flex items-center justify-between gap-3">
						<span className="font-semibold text-lg">Popular</span>
						<span
							className="rounded-full px-4 py-1.5 font-medium text-sm transition-[background-color] duration-300 motion-reduce:transition-none"
							style={{ backgroundColor: theme.preview.canvas }}
						>
							Movies and shows
						</span>
					</div>
					<div className="mt-4 grid grid-cols-3 gap-3">
						{YEAR_EXAMPLE.picks.map((item) => (
							<div
								key={item.title}
								className="relative aspect-2/3 overflow-hidden rounded-xl"
							>
								<Image
									src={landingCoverUrl(item)}
									alt=""
									fill
									sizes="(min-width: 1024px) 12rem, 28vw"
									className="object-cover"
								/>
							</div>
						))}
					</div>
				</div>
			</div>
			<fieldset className="mt-5">
				<legend className="sr-only">Try a theme</legend>
				<div className="grid grid-cols-3 gap-2">
					{APP_THEME_LIST.map((option) => {
						const isOn = option.className === themeId;
						return (
							<button
								key={option.className}
								type="button"
								aria-pressed={isOn}
								onClick={() => setThemeId(option.className)}
								className={cn(
									"flex min-h-14 cursor-pointer select-none items-center gap-2.5 rounded-2xl px-2.5 text-left transition-[background-color] duration-150 sm:px-3",
									isOn
										? "bg-foreground/14"
										: "[@media(hover:hover)]:hover:bg-foreground/6",
									LANDING_FOCUS_CLASS,
								)}
							>
								<span
									aria-hidden
									className="size-6 shrink-0 rounded-full max-sm:hidden"
									style={{
										backgroundImage: `linear-gradient(135deg, ${option.preview.accent} 50%, ${option.preview.canvas} 50%)`,
									}}
								/>
								<span className="min-w-0 leading-tight">
									<span className="block font-medium text-base">
										{option.label}
									</span>
									<span className="block text-foreground/75 text-sm">
										{appThemeTierLabel(option.tier)}
									</span>
								</span>
							</button>
						);
					})}
				</div>
			</fieldset>
		</div>
	);
}
