import {
	type LogoDevLogoUrlOptions,
	logoDevDomainLogoUrl,
} from "@/lib/logo-dev-company-logo-url";

/**
 * Brand domains for platform and store names. Logo.dev PNG by domain is the
 * mark; IGDB platform images are full plates and are not used when this hits.
 */
const PLATFORM_LOGO_DEV: readonly {
	test: RegExp;
	domain: string;
	label: string;
}[] = [
	{ test: /playstation/i, domain: "playstation.com", label: "PlayStation" },
	{ test: /xbox/i, domain: "xbox.com", label: "Xbox" },
	{ test: /nintendo|switch/i, domain: "nintendo.com", label: "Nintendo" },
	{ test: /\bsteam\b/i, domain: "steampowered.com", label: "Steam" },
	{ test: /^windows$/i, domain: "microsoft.com", label: "Windows" },
	{ test: /^macos$/i, domain: "apple.com", label: "macOS" },
];

const PLATFORM_LOGO_DEV_PNG: LogoDevLogoUrlOptions = {
	format: "png",
	width: 80,
	height: 80,
	theme: "dark",
	retina: true,
	fallback: "404",
};

export function logoDevDomainForPlatformName(name: string): string | null {
	const trimmed = name.trim();
	if (!trimmed) return null;
	return (
		PLATFORM_LOGO_DEV.find((row) => row.test.test(trimmed))?.domain ?? null
	);
}

/** One Logo.dev PNG per brand. Repeated platform names collapse to a single mark. */
export function platformLogoDevMarks(
	names: readonly string[],
): { name: string; logoUrl: string }[] {
	const seen = new Set<string>();
	const marks: { name: string; logoUrl: string }[] = [];
	for (const name of names) {
		const row = PLATFORM_LOGO_DEV.find((entry) => entry.test.test(name.trim()));
		if (!row || seen.has(row.domain)) continue;
		const logoUrl = logoDevDomainLogoUrl(row.domain, PLATFORM_LOGO_DEV_PNG);
		if (!logoUrl) continue;
		seen.add(row.domain);
		marks.push({ name: row.label, logoUrl });
	}
	return marks;
}
