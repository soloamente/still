# Auth forms — polish + accessibility (piece 1 of 4)

Date: 2026-12-08 · Status: approved

Part 1 of the login expansion (2 = social buttons + last-used hint, 3 = passkeys + email code, 4 = Steam). Web forms only — no server or DB change.

## Scope

`/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password` (`apps/web/src/components/auth/*-form.tsx`).

## Design

1. **One field component.** `components/auth/field.tsx` (`Field`) is the only auth field. All four forms use it; the hand-copied label/input/error blocks go away.
2. **Floating label.** The label sits inside the input like a placeholder and moves to a small top label on focus or when the field has a value (`:placeholder-shown` + `peer`, CSS only). Placeholder is a single space for the `:placeholder-shown` hook. Reduced motion → no transition.
3. **Password variant** (`type="password"`):
   - Show/hide toggle: real `<button type="button">` at the field's trailing edge, `aria-pressed`, `aria-label` "Show password" / "Hide password", `aria-controls` the input. Stays in tab order after the input.
   - Caps Lock hint: "Caps Lock is on" under the field while focused and `getModifierState("CapsLock")` is true, `aria-live="polite"`.
4. **Submit:**
   - Buttons are never disabled for empty fields — validation shows inline errors instead. Disabled only while submitting.
   - On failed submit, focus the first invalid field.
   - Server error lines get `role="alert"`.
   - `AuthSubmitButton` sets `aria-busy` while submitting and keeps an sr-only `busyLabel` ("Signing in…") so the spinner swap is announced.
   - Sign-up shows email/password errors inline (not only toasts) when the signature pad is started with invalid fields.
5. **Forgot password:** after submit, focus moves to the confirmation (`tabIndex={-1}`, `role="status"`).

## Out of scope

Signature pad internals; social providers; passkeys / email codes; Steam.

## Testing

- Unit: caps-lock detection helper and password visibility toggle (`bun test`).
- Browser: all four pages — tab order, toggle, caps hint, empty submit focuses first field, server error announced, 200% zoom on mobile width.
