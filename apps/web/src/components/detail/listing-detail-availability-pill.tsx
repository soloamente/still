/**
 * Small pill above the detail title when the title is not out yet
 * (film not in the patron's region, unaired show, unreleased game).
 * Same shape as the header's BETA / SOON tags: a light pill with short caps.
 */
export function ListingDetailAvailabilityPill({
	label,
	when,
}: {
	/** Short tag, e.g. "Coming soon" or "Not available yet". */
	label: string;
	/** Optional date line beside the tag, e.g. "In theaters Jan 14, 2027". */
	when?: string | null;
}) {
	const lead = label.replace(/\.$/, "");
	const date = when?.replace(/\.$/, "") ?? null;
	return (
		<p className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm">
			<span className="sr-only">
				{lead}
				{date ? `. ${date}` : ""}
			</span>
			<span
				aria-hidden
				className="rounded-full bg-foreground px-2.5 py-1 font-semibold text-[0.6875rem] text-background uppercase leading-none tracking-wide"
			>
				{lead}
			</span>
			{date ? (
				<span aria-hidden className="font-medium text-foreground/85">
					{date}
				</span>
			) : null}
		</p>
	);
}
