import { describe, expect, mock, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import type { CastCrewSearchHit } from "@/lib/cast-crew-search-query";
import type { ProfileSearchHit } from "@/lib/profile-search-query";

// Portraits pull in `next/image`, and the avatar helpers read the public env.
process.env.NEXT_PUBLIC_SERVER_URL ??= "http://localhost:3000";
mock.module("@/components/profile/patron-portrait-with-aura", () => ({
	PatronPortraitWithAura: () => null,
}));

const { SearchDialogPeopleTab } = await import("./search-dialog-people-tab");

const member: ProfileSearchHit = {
	userId: "u1",
	handle: "ada",
	displayName: "Ada Lovelace",
	image: null,
	avatarIsAnimated: false,
	diaryMetalTier: null,
	planTier: "still",
	staffRole: null,
	relationship: "mutual",
};

const actor: CastCrewSearchHit = {
	id: 7,
	name: "Adam Driver",
	profileUrl: null,
	knownForDepartment: "Acting",
	knownForTitles: [],
};

function render(
	props: Partial<Parameters<typeof SearchDialogPeopleTab>[0]>,
): string {
	return renderToStaticMarkup(
		<SearchDialogPeopleTab
			members={[]}
			castCrew={[]}
			loading={false}
			onSelectMember={() => undefined}
			onSelectPerson={() => undefined}
			{...props}
		/>,
	);
}

describe("SearchDialogPeopleTab", () => {
	test("shows a patron when no cast or crew matches", () => {
		const html = render({ members: [member] });
		expect(html).toContain("Ada Lovelace");
		expect(html).toContain("@ada");
		expect(html).toContain("Mutual");
	});

	test("lists patrons above cast and crew, sharing one arrow-key order", () => {
		const html = render({ members: [member], castCrew: [actor] });
		expect(html.indexOf("Ada Lovelace")).toBeLessThan(
			html.indexOf("Adam Driver"),
		);
		expect(html.indexOf('data-search-dialog-result-index="0"')).toBeLessThan(
			html.indexOf("Ada Lovelace"),
		);
		expect(html).toContain('data-search-dialog-result-index="1"');
	});

	test("puts music artists between patrons and cast and crew", () => {
		const html = render({
			members: [member],
			artists: [
				{ id: "a1", name: "Adam Lambert", disambiguation: "American singer" },
			],
			castCrew: [actor],
		});
		expect(html.indexOf("Ada Lovelace")).toBeLessThan(
			html.indexOf("Adam Lambert"),
		);
		expect(html.indexOf("Adam Lambert")).toBeLessThan(
			html.indexOf("Adam Driver"),
		);
		expect(html).toContain('data-search-dialog-result-index="2"');
	});

	test("shows cast and crew while artists are still loading", () => {
		const html = render({ castCrew: [actor], artistsLoading: true });
		expect(html).toContain("Adam Driver");
		expect(html).toContain('data-slot="skeleton"');
	});

	test("leads with a photo card that says who they are and what they made", () => {
		const html = render({
			castCrew: [
				{
					...actor,
					profileUrl: "https://image.tmdb.org/t/p/w185/adam.jpg",
					knownForTitles: ["Paterson"],
					knownForPosterUrls: ["https://image.tmdb.org/t/p/w185/p.jpg"],
				},
				{ ...actor, id: 8, name: "Adam Unknown" },
			],
		});
		expect(html).toContain('data-size="top"');
		expect(html).toContain("Adam Driver, Actor, known for Paterson");
		expect(html).toContain("/p.jpg");
		// Without a photo there is a plain row, not another card.
		expect(html.match(/person-card /g)).toHaveLength(1);
		expect(html).toContain("Adam Unknown");
	});

	test("shows a skeleton only while the first answer is pending", () => {
		expect(render({ loading: true })).toContain('data-slot="skeleton"');
		expect(render({})).toBe("");
	});
});
