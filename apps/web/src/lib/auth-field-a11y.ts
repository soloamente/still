/** Small, DOM-light helpers shared by the auth form fields. */

type ModifierEvent = { getModifierState?: (key: "CapsLock") => boolean };

/** True when a keyboard/pointer event reports Caps Lock on (false if the browser cannot tell). */
export function isCapsLockOn(event: ModifierEvent): boolean {
	return typeof event.getModifierState === "function"
		? event.getModifierState("CapsLock")
		: false;
}

/** Accessible name for the password visibility toggle. */
export function passwordToggleLabel(isVisible: boolean): string {
	return isVisible ? "Hide password" : "Show password";
}

export const firstInvalidFieldSelector =
	'input[aria-invalid="true"]:not([disabled])';

/**
 * Focus the first invalid input inside `root` once React has painted the
 * `aria-invalid` flags from a failed submit.
 */
export function focusFirstInvalidField(root: HTMLElement | null): void {
	if (!root) return;
	requestAnimationFrame(() => {
		root.querySelector<HTMLInputElement>(firstInvalidFieldSelector)?.focus();
	});
}
