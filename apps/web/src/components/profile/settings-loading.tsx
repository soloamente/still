/** Holds the shape of a section while the profile loads. */
export function SettingsLoading() {
	return (
		<div
			aria-hidden
			className="mx-auto flex w-full max-w-3xl animate-pulse flex-col gap-10 [animation-delay:300ms] motion-reduce:animate-none"
		>
			{["h-64", "h-44", "h-52"].map((height) => (
				<div key={height} className="flex flex-col gap-3">
					<div className="mx-6 h-5 w-32 rounded-full bg-background" />
					<div className={`rounded-mobbin-3xl bg-background ${height}`} />
				</div>
			))}
		</div>
	);
}
