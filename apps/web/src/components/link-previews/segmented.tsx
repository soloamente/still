"use client";

import { type KeyboardEvent, useLayoutEffect, useRef, useState } from "react";

export interface SegmentOption<T extends string> {
	value: T;
	label: string;
}

type SegmentedProps<T extends string> = {
	label: string;
	value: T;
	options: SegmentOption<T>[];
	onChange: (value: T) => void;
};

/** Radio-group pill with a sliding thumb (placed before it may animate). */
export function Segmented<T extends string>({
	label,
	value,
	options,
	onChange,
}: SegmentedProps<T>) {
	const refs = useRef<(HTMLButtonElement | null)[]>([]);
	const [thumb, setThumb] = useState<{ x: number; width: number } | null>(null);
	const [isPlaced, setIsPlaced] = useState(false);
	const index = Math.max(
		0,
		options.findIndex((o) => o.value === value),
	);

	useLayoutEffect(() => {
		const place = () => {
			const el = refs.current[index];
			if (el) setThumb({ x: el.offsetLeft, width: el.offsetWidth });
		};
		place();
		const frame = requestAnimationFrame(() => setIsPlaced(true));
		window.addEventListener("resize", place);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("resize", place);
		};
	}, [index]);

	const select = (next: number) => {
		const option = options[(next + options.length) % options.length];
		if (!option) return;
		onChange(option.value);
		refs.current[(next + options.length) % options.length]?.focus();
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
			event.preventDefault();
			select(index - 1);
		} else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
			event.preventDefault();
			select(index + 1);
		}
	};

	return (
		<div className="lp-segmented" role="radiogroup" aria-label={label}>
			<span
				className="lp-segmented-thumb"
				data-placed={isPlaced ? "true" : undefined}
				style={
					thumb
						? {
								transform: `translateX(${thumb.x - 3}px)`,
								width: thumb.width,
								left: 3,
							}
						: undefined
				}
			/>
			{options.map((option, i) => {
				const isChecked = i === index;
				return (
					// biome-ignore lint/a11y/useSemanticElements: pill radios with a sliding thumb and roving tabindex
					<button
						key={option.value}
						ref={(el) => {
							refs.current[i] = el;
						}}
						type="button"
						role="radio"
						aria-checked={isChecked}
						tabIndex={isChecked ? 0 : -1}
						className="lp-segment"
						onClick={() => onChange(option.value)}
						onKeyDown={handleKeyDown}
					>
						{option.label}
					</button>
				);
			})}
		</div>
	);
}
