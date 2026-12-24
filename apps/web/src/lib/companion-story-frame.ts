/** A box in the pinned screen, in pixels from its top left corner. */
export type StoryBox = {
	x: number;
	y: number;
	width: number;
	height: number;
	radius: number;
};

export type StoryLayout = {
	width: number;
	height: number;
	/** Where the poster sits in the diary. */
	diary: StoryBox;
	/** Where the artwork sits in the status friends see. */
	status: StoryBox;
	/** The top of a profile. */
	banner: StoryBox;
};

/** What stays in view as the picture is cropped: the riders on the road. */
const FOCUS = { x: 0.5, y: 0.64 } as const;

/** When each part of the story happens, as shares of the scroll. */
export const STORY_MOMENTS = {
	heroOut: [0.02, 0.1],
	toDiary: [0.03, 0.22],
	diaryIn: [0.16, 0.23],
	posterIn: [0.19, 0.25],
	/** The score lands once the poster has. */
	scoreIn: [0.25, 0.28],
	posterOut: [0.39, 0.43],
	diaryOut: [0.42, 0.47],
	toStatus: [0.42, 0.56],
	discordIn: [0.46, 0.55],
	discordOut: [0.7, 0.76],
	toBanner: [0.72, 0.86],
	profileIn: [0.77, 0.87],
} as const satisfies Record<string, readonly [number, number]>;

export type StoryMoment = keyof typeof STORY_MOMENTS;

const clamp = (value: number, min: number, max: number) =>
	Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, share: number) =>
	from + (to - from) * share;

/** 0 before the moment, 1 after it, straight in between. */
export function storyShare(progress: number, moment: StoryMoment): number {
	const [start, end] = STORY_MOMENTS[moment];
	return clamp((progress - start) / (end - start), 0, 1);
}

const easeInOut = (share: number) => share * share * (3 - 2 * share);

function mixBox(from: StoryBox, to: StoryBox, share: number): StoryBox {
	return {
		x: mix(from.x, to.x, share),
		y: mix(from.y, to.y, share),
		width: mix(from.width, to.width, share),
		height: mix(from.height, to.height, share),
		radius: mix(from.radius, to.radius, share),
	};
}

/** Where the picture's visible part is at this point of the scroll. */
export function storyBoxAt(progress: number, layout: StoryLayout): StoryBox {
	const full = {
		x: 0,
		y: 0,
		width: layout.width,
		height: layout.height,
		radius: 0,
	};
	const inDiary = mixBox(
		full,
		layout.diary,
		easeInOut(storyShare(progress, "toDiary")),
	);
	const inStatus = mixBox(
		inDiary,
		layout.status,
		easeInOut(storyShare(progress, "toStatus")),
	);
	return mixBox(
		inStatus,
		layout.banner,
		easeInOut(storyShare(progress, "toBanner")),
	);
}

/**
 * Draws the full-screen picture into a box with a move, a scale and a crop, so
 * it is never laid out again. The crop is in the picture's own size, which is
 * why everything in it is divided by the scale.
 */
export function storyPictureStyle(
	box: StoryBox,
	{ width, height }: Pick<StoryLayout, "width" | "height">,
): { transform: string; clipPath: string } {
	const scale = Math.max(box.width / width, box.height / height);
	const place = (start: number, size: number, full: number, focus: number) =>
		clamp(
			start + size / 2 - focus * full * scale,
			start + size - full * scale,
			start,
		);
	const x = place(box.x, box.width, width, FOCUS.x);
	const y = place(box.y, box.height, height, FOCUS.y);
	const left = (box.x - x) / scale;
	const top = (box.y - y) / scale;
	const right = width - left - box.width / scale;
	const bottom = height - top - box.height / scale;
	const px = (value: number) => `${Math.max(0, value).toFixed(2)}px`;
	return {
		transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(5)})`,
		clipPath: `inset(${px(top)} ${px(right)} ${px(bottom)} ${px(left)} round ${px(box.radius / scale)})`,
	};
}
