"use client";

import { cn } from "@still/ui/lib/utils";
import {
	ColorPicker,
	ColorPickerArea,
	ColorPickerAreaThumb,
	ColorPickerInput,
	ColorPickerSlider,
	ColorPickerSliderThumb,
} from "@ui-sdk/react/color-picker";

import {
	type CustomProfileAccent,
	isCustomProfileAccent,
} from "@/lib/profile-appearance";

const HEX_COLOR_LENGTH = "#rrggbb".length;

const THUMB_CLASS = cn(
	"size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[var(--color-picker-color)]",
	"shadow-[0_1px_4px_rgba(0,0,0,0.45)] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
);

/** Mix any color: shade area, hue slider and a field for a hex code. */
export function MeCustomAccentPicker({
	value,
	onChange,
}: {
	value: CustomProfileAccent;
	onChange: (next: CustomProfileAccent) => void;
}) {
	return (
		<ColorPicker
			aria-label="Custom accent"
			value={value}
			format="hex"
			onValueChange={(next) => {
				// A typed color can carry transparency; an accent is always solid.
				const solid = next.slice(0, HEX_COLOR_LENGTH).toLowerCase();
				if (isCustomProfileAccent(solid)) onChange(solid);
			}}
			onKeyDown={(event) => {
				// Enter confirms the hex code; it must not also submit the Settings form.
				if (event.key === "Enter") event.preventDefault();
			}}
			className="grid gap-4 rounded-xl bg-card p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:gap-5"
		>
			<ColorPickerArea className="relative h-40 w-full cursor-crosshair touch-none rounded-lg [background:var(--color-area-background)]">
				<ColorPickerAreaThumb className={THUMB_CLASS} />
			</ColorPickerArea>
			<div className="flex flex-col justify-between gap-4">
				<ColorPickerSlider
					channel="hue"
					className="relative h-4 w-full cursor-pointer touch-none rounded-full [background:var(--color-slider-background)]"
				>
					<ColorPickerSliderThumb className={cn("top-1/2", THUMB_CLASS)} />
				</ColorPickerSlider>
				<div className="flex flex-col gap-1.5">
					<span aria-hidden className="text-muted-foreground text-sm">
						Hex code
					</span>
					<ColorPickerInput
						aria-label="Hex code"
						spellCheck={false}
						autoComplete="off"
						className="h-11 w-full rounded-xl bg-background px-3.5 text-base text-foreground tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					/>
				</div>
			</div>
		</ColorPicker>
	);
}
