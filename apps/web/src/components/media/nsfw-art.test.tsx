import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { NsfwArt, NsfwSettingsProvider } from "./nsfw-art";

const poster = <a href="/movies/1">Poster</a>;

describe("NsfwArt", () => {
	test("hides the picture in the server HTML, before any script runs", () => {
		const html = renderToStaticMarkup(
			<NsfwArt isNsfw title="Young Mother">
				{poster}
			</NsfwArt>,
		);
		expect(html).toContain('data-hidden=""');
		expect(html).toContain('aria-label="Show poster for Young Mother"');
	});

	test("keeps the title link outside the show button, so one press opens it", () => {
		const html = renderToStaticMarkup(
			<NsfwArt isNsfw title="Young Mother">
				{poster}
			</NsfwArt>,
		);
		expect(html).toMatch(/<a href="\/movies\/1">Poster<\/a>.*<button/);
	});

	test("prints the title over the blur only when asked", () => {
		const plain = renderToStaticMarkup(
			<NsfwArt isNsfw title="Young Mother">
				{poster}
			</NsfwArt>,
		);
		const titled = renderToStaticMarkup(
			<NsfwArt isNsfw showTitle title="Young Mother">
				{poster}
			</NsfwArt>,
		);
		expect(plain).not.toContain(">Young Mother<");
		expect(titled).toContain(">Young Mother<");
	});

	test("leaves other titles untouched", () => {
		expect(
			renderToStaticMarkup(
				<NsfwArt isNsfw={false} title="Dune">
					{poster}
				</NsfwArt>,
			),
		).toBe('<a href="/movies/1">Poster</a>');
	});

	test("leaves everything untouched when the setting is off", () => {
		expect(
			renderToStaticMarkup(
				<NsfwSettingsProvider isBlurOn={false}>
					<NsfwArt isNsfw title="Young Mother">
						{poster}
					</NsfwArt>
				</NsfwSettingsProvider>,
			),
		).toBe('<a href="/movies/1">Poster</a>');
	});
});
