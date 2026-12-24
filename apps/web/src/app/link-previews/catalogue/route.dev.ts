import {
	enqueueManifestWrite,
	writeFileAtomic,
} from "@/lib/link-previews/server/manifest-store";
import { CATALOGUE_FILE } from "@/lib/link-previews/server/paths";
import {
	errorReply,
	guardWrite,
	jsonReply,
	LinkPreviewRequestError,
	readJsonLimited,
} from "@/lib/link-previews/server/request-guard";
import { parseCatalogueConfig } from "@/lib/og/og-catalogue-card";

/** Dev-only: save the generated catalogue cards' settings (`og-catalogue.json`). */

const BODY_LIMIT = 4 * 1024;

export async function POST(req: Request): Promise<Response> {
	const refused = guardWrite(req, ["application/json"]);
	if (refused) return refused;
	try {
		const body = await readJsonLimited(
			req,
			BODY_LIMIT,
			() => "The settings are too large.",
		);
		const config = parseCatalogueConfig(body);
		if (typeof config === "string") {
			throw new LinkPreviewRequestError(400, config);
		}
		await enqueueManifestWrite(() =>
			writeFileAtomic(CATALOGUE_FILE, `${JSON.stringify(config, null, 2)}\n`),
		);
		return jsonReply({ config });
	} catch (error) {
		if (error instanceof LinkPreviewRequestError) {
			return errorReply(error.status, error.message);
		}
		console.error("[link-previews] catalogue save failed", error);
		return errorReply(500, "The card settings could not be saved. Try again.");
	}
}
