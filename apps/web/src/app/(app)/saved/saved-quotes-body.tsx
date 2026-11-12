import { QuotesLobbyBrowseLink } from "@/components/quotes/quotes-kind-chips";
import { QuotesLobbyInfinite } from "@/components/quotes/quotes-lobby-infinite";
import { QuotesSubmissionsInfinite } from "@/components/quotes/quotes-submissions-infinite";
import { fetchMyQuoteSubmissionsServer } from "@/lib/fetch-my-quote-submissions-server";
import { fetchMySavedQuotesServer } from "@/lib/fetch-my-saved-quotes-server";
import {
	type QuotesLobbyKind,
	type QuotesLobbyView,
	type QuotesSubmissionStatusFilter,
	quotesLobbySearchState,
} from "@/lib/quotes-lobby";
import { quotesLobbyEmptyCopy } from "@/lib/quotes-lobby-empty-copy";

function QuotesLobbyEmptyState({
	title,
	body,
	ctaLabel,
}: {
	title: string;
	body: string;
	ctaLabel: string;
}) {
	return (
		<div
			className="flex min-h-[min(40vh,20rem)] flex-1 flex-col items-center justify-center px-4 py-10 text-center"
			role="status"
		>
			<div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 rounded-2xl bg-background px-6 py-12 sm:px-10 sm:py-14">
				<div className="space-y-2">
					<p className="text-balance font-semibold text-foreground text-lg tracking-tight">
						{title}
					</p>
					<p className="text-pretty text-muted-foreground text-sm leading-relaxed">
						{body}
					</p>
				</div>
				<QuotesLobbyBrowseLink label={ctaLabel} />
			</div>
		</div>
	);
}

export default async function QuotesSavedBody({
	searchParams,
}: {
	searchParams: Record<string, string | undefined>;
}) {
	const { kind, view, status } = quotesLobbySearchState(searchParams);

	if (view === "submitted") {
		const page = await fetchMyQuoteSubmissionsServer({
			kind,
			status: status as QuotesSubmissionStatusFilter,
			page: 1,
		});
		const emptyCopy = quotesLobbyEmptyCopy({
			view: "submitted",
			kind,
			status,
		});
		if (page.items.length === 0) {
			return (
				<QuotesLobbyEmptyState
					title={emptyCopy.title}
					body={emptyCopy.body}
					ctaLabel={emptyCopy.ctaLabel}
				/>
			);
		}
		return (
			<QuotesSubmissionsInfinite
				seeds={page.items}
				initialHasMore={page.hasMore}
				kind={kind}
				status={status}
			/>
		);
	}

	const page = await fetchMySavedQuotesServer({ kind, page: 1 });
	const emptyCopy = quotesLobbyEmptyCopy({
		view: "saved",
		kind,
		status: "all",
	});
	if (page.items.length === 0) {
		return (
			<QuotesLobbyEmptyState
				title={emptyCopy.title}
				body={emptyCopy.body}
				ctaLabel={emptyCopy.ctaLabel}
			/>
		);
	}
	return (
		<QuotesLobbyInfinite
			seeds={page.items}
			initialHasMore={page.hasMore}
			kind={kind as QuotesLobbyKind}
		/>
	);
}
