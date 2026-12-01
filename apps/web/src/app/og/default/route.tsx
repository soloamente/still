import { ImageResponse } from "next/og";

import { OgDefaultCard, ogPublicCacheOptions } from "@/lib/og/og-satori-layout";

/** Branded Sense-only OG — global metadata fallback. */
export async function GET() {
	return new ImageResponse(<OgDefaultCard />, ogPublicCacheOptions(86_400));
}
