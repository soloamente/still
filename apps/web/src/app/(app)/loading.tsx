/**
 * Fallback for the `(app)` segment while a route's server work starts. Plain
 * canvas on purpose: every route paints its own skeleton (`loading.tsx` or the
 * page's Suspense fallbacks) right after, and a generic poster grid here read
 * as a second, unrelated loader before the real one. Matches `AppLayoutFallback`.
 */
export default function AppLoading() {
	return (
		<div
			role="status"
			aria-busy="true"
			aria-label="Loading"
			className="min-h-svh bg-background"
		/>
	);
}
