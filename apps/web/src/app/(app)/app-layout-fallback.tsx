/**
 * Static shell painted while the `(app)` layout resolves the session and
 * profile. Deliberately empty canvas: every route's own `loading.tsx` follows
 * right after, so a generic skeleton here read as a second, different loader
 * before the real one. No request data — safe to prerender.
 */
export function AppLayoutFallback() {
	return (
		<div
			role="status"
			aria-busy="true"
			aria-label="Loading"
			className="min-h-svh bg-background"
		/>
	);
}
