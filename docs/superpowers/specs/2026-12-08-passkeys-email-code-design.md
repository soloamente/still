# Passkeys + email sign-in code (piece 3 of 4)

Date: 2026-12-08 · Status: approved

Follows piece 2 (`2026-12-08-social-sign-in-design.md`). Next: 4 = Steam (OpenID 2.0).

## Email sign-in code

- Better Auth built-in `emailOTP` plugin (`better-auth/plugins`), no new package.
- 6 digits, expires in **10 minutes**, **3** wrong tries, then a new code is needed.
- Sign-up is open: a code for an unknown email creates the account (Better Auth default, `disableSignUp: false`); new users land on **`/onboarding`**. A verified code marks the email verified.
- Only the `sign-in` type is sent by this plugin. Email verification and password reset keep their existing link emails.
- Email: `SignInCodeEmail` in `packages/auth/src/emails/`, same `AuthEmailLayout`. It never says whether an account exists ("If you didn't try to sign in to Sense, you can ignore this email.").
- Dev: when Resend is not configured, the code is logged to the API console so the flow is testable locally.
- Rate limit: the plugin's built-in limit, 3 requests per 60s per IP on each email-code endpoint (Better Auth enforces rate limits in production). Codes are stored hashed (`storeOTP: "hashed"`).
- Last-used hint: `lastLoginMethod({ customResolveMethod })` maps `/sign-in/email-otp` to **`email`** (same row as password sign-in).

### UI (`/sign-in`)

- Under **Sign in**, one quiet row of text buttons: **Email me a code instead** · **Sign in with a passkey**. The code button uses the email typed so far (asks for it if empty).
- Step 2 replaces the form: "Enter the code we sent to {email}", one field (`inputMode="numeric"`, `autoComplete="one-time-code"`, `maxLength=6`, digits only), **Sign in** submit.
- **Resend code** disabled for 30s after each send (live countdown, `aria-live` polite only on state change). **Use a different email** returns to step 1 keeping the email.
- Errors map to calm copy: wrong code, expired code, too many attempts, rate limited, generic fallback. Errors use `AuthServerError` (`role="alert"`) and focus moves to the code field.

## Passkeys

- Package **`@better-auth/passkey@1.6.9`** (server `passkey()`, client `passkeyClient()`), workspace catalog entry.
- Migration **`0056_passkey`**: `passkey` table (`id`, `name`, `public_key`, `user_id` → `user.id` cascade, `credential_id`, `counter`, `device_type`, `backed_up`, `transports`, `created_at`, `aaguid`) + indexes on `user_id` and `credential_id`; Drizzle schema in `packages/db/src/schema/auth.ts`; registered in `_journal.json`.
- `rpID` = hostname of `BETTER_AUTH_URL`, `rpName` = "Sense", `origin` = `BETTER_AUTH_URL` origin (the web host, since `/api/auth` is served through it).
- Sign-in: **Sign in with a passkey** text button in the row under **Sign in** (only after mount, when WebAuthn is available in a secure context). The email field uses `autoComplete="username webauthn"` and the page starts conditional UI (`autoFill: true`) when supported, so saved passkeys appear in autofill.
- Settings → Profile: **Passkeys** section (`MePasskeys`, before Discord). It lists each passkey (device name such as "Windows" or "iPhone", added date) with **Add passkey** and **Remove** (inline "Remove this passkey?" confirm, no dialog). Without WebAuthn the list stays and **Add passkey** becomes a short note.
- Last-used hint already resolves `passkey`.

## Testing

- Unit: code-step helpers (`sanitizeSignInCode`, `signInCodeErrorMessage`, `resendSecondsLeft`), sign-in code email render, server config helpers (`passkeyRelyingParty`, `shouldSendEmailOtp`, `resolveExtraLoginMethod`), passkey support + default device names.
- Browser: full code flow with the dev-logged code; passkey button + Settings block render. A real passkey ceremony needs a device authenticator (user check).
