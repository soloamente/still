/**
 * Steam sends PC requirements as an HTML fragment:
 * `<strong>Minimum:</strong><br><ul><li><strong>OS:</strong> Windows 11<br></li>…</ul>`.
 * Turn it into plain label / value rows for the Info tab.
 */

export type GameRequirementRow = { label: string; value: string };

const ENTITIES: Record<string, string> = {
	"&amp;": "&",
	"&lt;": "<",
	"&gt;": ">",
	"&quot;": '"',
	"&#39;": "'",
	"&apos;": "'",
	"&nbsp;": " ",
	"&reg;": "®",
	"&trade;": "™",
	"&copy;": "©",
};

function decodeEntities(text: string): string {
	return text
		.replace(/&#(\d+);/g, (_, code: string) =>
			String.fromCodePoint(Number.parseInt(code, 10)),
		)
		.replace(/&[a-z]+;/gi, (entity) => ENTITIES[entity] ?? entity);
}

function plainText(html: string): string {
	return decodeEntities(
		html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, ""),
	)
		.replace(/\s+/g, " ")
		.trim();
}

/** Fixed order so Minimum and Recommended line up row by row. */
const LABEL_ORDER = [
	"OS",
	"Processor",
	"Memory",
	"Graphics",
	"DirectX",
	"Network",
	"Storage",
	"Sound Card",
	"VR Support",
	"Additional Notes",
];

function labelRank(label: string): number {
	const index = LABEL_ORDER.findIndex(
		(known) => known.toLowerCase() === label.toLowerCase(),
	);
	return index === -1 ? LABEL_ORDER.length : index;
}

/**
 * Rows from one requirements fragment. List items become label/value pairs;
 * text outside a list (some games write a paragraph) becomes one "Notes" row.
 */
export function parseGameRequirements(
	html: string | null | undefined,
): GameRequirementRow[] {
	if (!html?.trim()) return [];
	const rows: GameRequirementRow[] = [];
	const items = html.match(/<li[^>]*>[\s\S]*?(?=<\/li>|<li|$)/gi) ?? [];
	for (const item of items) {
		const labelled = item.match(/<strong>([\s\S]*?)<\/strong>([\s\S]*)/i);
		if (labelled) {
			const label = plainText(labelled[1] ?? "").replace(/:\s*$/, "");
			const value = plainText(labelled[2] ?? "").replace(/^:\s*/, "");
			if (label && value) rows.push({ label, value });
			continue;
		}
		const text = plainText(item);
		if (text) rows.push({ label: "Notes", value: text });
	}
	if (rows.length === 0) {
		// No list — drop the "Minimum:" heading Steam puts first and keep the text.
		const text = plainText(html).replace(/^(minimum|recommended):\s*/i, "");
		if (text) rows.push({ label: "Notes", value: text });
	}
	return rows
		.map((row, index) => ({ row, index }))
		.sort(
			(a, b) =>
				labelRank(a.row.label) - labelRank(b.row.label) || a.index - b.index,
		)
		.map(({ row }) => row);
}
