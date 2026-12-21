/** bun run scripts/close-up-links.ts https://your-sense-address */
const TESTERS = 10;
const origin = process.argv[2];
if (!origin || !URL.canParse(origin)) {
	console.error("Usage: bun run scripts/close-up-links.ts <site address>");
	process.exit(1);
}
for (let i = 1; i <= TESTERS; i += 1) {
	const code = `t-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
	console.log(`${i}. ${new URL(`/close-up?p=${code}`, origin)}`);
}
