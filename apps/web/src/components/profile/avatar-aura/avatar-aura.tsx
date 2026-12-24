import type { ReactNode } from "react";

import {
	avatarAuraVisualClassName,
	resolveAvatarAuraVisual,
} from "@/components/profile/avatar-aura/avatar-aura-tier";

/**
 * Thin foil ring for paid plans and staff. It sits outside the photo and takes no
 * layout space, so framed and plain portraits line up. Painted in globals.css.
 */
export function AvatarAura({
	planTier,
	staffRole,
	children,
}: {
	planTier?: unknown;
	staffRole?: unknown;
	children: ReactNode;
}) {
	const ringClass = avatarAuraVisualClassName(
		resolveAvatarAuraVisual({ planTier, staffRole }),
	);
	if (!ringClass) return <>{children}</>;

	return (
		<span className="relative inline-flex size-full">
			<span className={`avatar-aura-ring ${ringClass}`} aria-hidden />
			{children}
		</span>
	);
}
