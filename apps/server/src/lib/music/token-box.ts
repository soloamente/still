import {
	createCipheriv,
	createDecipheriv,
	hkdfSync,
	randomBytes,
} from "node:crypto";

/**
 * Encrypts service tokens before they are stored. The owner and service are
 * bound in, so a stored value copied to another row won't open.
 */
const VERSION = "v1";
const IV_BYTES = 12;

function keyFrom(secret: string): Buffer {
	return Buffer.from(
		hkdfSync("sha256", secret, "", "sense:music-connection-tokens:v1", 32),
	);
}

export function sealToken(
	token: string,
	owner: string,
	secret: string,
): string {
	const iv = randomBytes(IV_BYTES);
	const cipher = createCipheriv("aes-256-gcm", keyFrom(secret), iv);
	cipher.setAAD(Buffer.from(owner));
	const body = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
	return [VERSION, iv, cipher.getAuthTag(), body]
		.map((part) =>
			typeof part === "string" ? part : part.toString("base64url"),
		)
		.join(".");
}

/** Null when the value was changed, belongs to another row, or the secret was replaced. */
export function openToken(
	sealed: string | null,
	owner: string,
	secret: string,
): string | null {
	const [version, iv, tag, body] = (sealed ?? "").split(".");
	if (version !== VERSION || !iv || !tag || !body) return null;
	try {
		const decipher = createDecipheriv(
			"aes-256-gcm",
			keyFrom(secret),
			Buffer.from(iv, "base64url"),
			{ authTagLength: 16 },
		);
		decipher.setAAD(Buffer.from(owner));
		decipher.setAuthTag(Buffer.from(tag, "base64url"));
		return Buffer.concat([
			decipher.update(Buffer.from(body, "base64url")),
			decipher.final(),
		]).toString("utf8");
	} catch {
		return null;
	}
}
