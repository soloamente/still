import { ImageResponse } from "next/og";

import { loadOgAlloFonts } from "@/lib/og/og-allo-font";
import {
	catalogueColors,
	catalogueLabel,
	OG_CATALOGUE_CONFIG,
	type OgCardData,
} from "@/lib/og/og-catalogue-card";
import { OgPlateCard } from "@/lib/og/og-plate-card";
import { OgDefaultCard, ogPublicCacheOptions } from "@/lib/og/og-satori-layout";

/** Catalogue cards are public — CDN-cache them for a day (Cache Components has no segment `revalidate`). */
const OG_LISTING_CACHE_SECONDS = 86_400;

/** Catalogue share card as a PNG response; the branded default when `card` is null. */
export async function renderOgListingCard(
	card: OgCardData | null,
): Promise<ImageResponse> {
	if (!card) {
		return new ImageResponse(
			<OgDefaultCard />,
			ogPublicCacheOptions(OG_LISTING_CACHE_SECONDS),
		);
	}
	const fonts = await loadOgAlloFonts();
	return new ImageResponse(
		<OgPlateCard
			label={catalogueLabel(card, OG_CATALOGUE_CONFIG)}
			title={card.title}
			imageUrl={card.imageUrl}
			colors={catalogueColors(OG_CATALOGUE_CONFIG.theme)}
		/>,
		{
			...ogPublicCacheOptions(OG_LISTING_CACHE_SECONDS),
			...(fonts.length ? { fonts } : {}),
		},
	);
}
