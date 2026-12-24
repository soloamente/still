import type { PlanTierId } from "@still/plans";

import { PatronPortraitWithAura } from "@/components/profile/patron-portrait-with-aura";
import type { StaffRole } from "@/lib/staff-role-labels";

/** Compact avatar — same proxy + `unoptimized` path as `ProfilePatronHeader`. */
export function NavUserAvatar({
	src,
	name,
	handle,
	size = "default",
	isAnimated = false,
	planTier = null,
	staffRole = null,
	presencePicker,
}: {
	src: string | null;
	name: string;
	handle: string;
	/** `compact` = single `size-8` for dense header icon rows (e.g. home sticky). */
	size?: "default" | "compact";
	isAnimated?: boolean;
	planTier?: PlanTierId | string | null;
	staffRole?: StaffRole | null;
	/** Only where the avatar is not itself inside a button. */
	presencePicker?: "start" | "center";
}) {
	const frame =
		size === "compact"
			? "size-8 rounded-full text-[10px]"
			: "size-8 rounded-full text-[10px] sm:size-9";
	const px = size === "compact" ? 32 : 36;

	return (
		<PatronPortraitWithAura
			handle={handle}
			avatarUrl={src}
			name={name}
			width={px}
			height={px}
			className={frame}
			isAnimated={isAnimated}
			planTier={planTier}
			staffRole={staffRole}
			presencePicker={presencePicker}
		/>
	);
}
