import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { SearchDialogEmptyState } from "./search-dialog-empty-state";

describe("SearchDialogEmptyState", () => {
	test("renders icon, copy and the next step as the only result", () => {
		const html = renderToStaticMarkup(
			<SearchDialogEmptyState
				mode="people"
				title="No one by that name"
				description="Try a full name."
				action={{ label: "Clear search", onPress: () => undefined }}
			/>,
		);
		expect(html).toContain("<svg");
		expect(html).toContain("No one by that name");
		expect(html).toContain("Clear search");
		expect(html).toContain('data-search-dialog-result-index="0"');
	});

	test("has no button without a next step", () => {
		const html = renderToStaticMarkup(
			<SearchDialogEmptyState mode="movie" title="Nothing" description="x" />,
		);
		expect(html).not.toContain("<button");
	});
});
