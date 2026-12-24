"use client";

import type { ComponentProps, ReactNode } from "react";

import { SUGGESTION_PRIMARY_BUTTON_CLASSNAME } from "@/components/home/suggestion-actions";
import { SuggestionMoreMenu } from "@/components/home/suggestion-more-menu";

/** One main button and the more menu, for cards that have no rating step. */
export function SuggestionCardButtons({
	icon,
	label,
	labelRest = "",
	disabled = false,
	onClick,
	menu,
}: {
	icon: ReactNode;
	/** Stays while the menu is open. */
	label: string;
	/** Rest of the label, tucked away while the menu is open. */
	labelRest?: string;
	disabled?: boolean;
	onClick: () => void;
	menu: Pick<ComponentProps<typeof SuggestionMoreMenu>, "title" | "items">;
}) {
	return (
		<div className="suggestion-step">
			<div className="suggestion-actions">
				<button
					type="button"
					aria-label={`${label}${labelRest}`}
					className={SUGGESTION_PRIMARY_BUTTON_CLASSNAME}
					disabled={disabled}
					onClick={onClick}
				>
					<span className="inline-flex items-center gap-2">
						{icon}
						<span>
							{label}
							{labelRest ? (
								<span className="suggestion-save-rest">
									<span>{labelRest}</span>
								</span>
							) : null}
						</span>
					</span>
				</button>
				<SuggestionMoreMenu {...menu} />
			</div>
		</div>
	);
}
