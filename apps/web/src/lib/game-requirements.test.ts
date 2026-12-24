import { describe, expect, test } from "bun:test";
import { parseGameRequirements } from "./game-requirements";

describe("parseGameRequirements", () => {
	test("turns Steam's list into ordered label/value rows", () => {
		const rows = parseGameRequirements(
			'<strong>Minimum:</strong><br><ul class="bb_ul"><li><strong>Memory:</strong> 12 GB RAM<br></li><li><strong>OS:</strong> 64-bit Windows 11<br></li><li><strong>Graphics:</strong> GTX 1660 &amp; RX 5500<br></li></ul>',
		);
		expect(rows).toEqual([
			{ label: "OS", value: "64-bit Windows 11" },
			{ label: "Memory", value: "12 GB RAM" },
			{ label: "Graphics", value: "GTX 1660 & RX 5500" },
		]);
	});

	test("keeps an unlabelled paragraph as notes", () => {
		expect(
			parseGameRequirements(
				"<strong>Minimum:</strong><br>Runs on most laptops.",
			),
		).toEqual([{ label: "Notes", value: "Runs on most laptops." }]);
	});

	test("empty input has no rows", () => {
		expect(parseGameRequirements(null)).toEqual([]);
		expect(parseGameRequirements("   ")).toEqual([]);
	});
});
