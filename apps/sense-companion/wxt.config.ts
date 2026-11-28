import { fileURLToPath } from "node:url";

import { defineConfig } from "wxt";

// Chrome Web Store rejects manifest `key`. Unpacked dev gets a generated id from Chrome.
// Chrome + Edge first. Firefox build stays off until we add it later.
// `webExt.disabled` keeps WXT from launching Chrome over CDP; load the
// unpacked build from chrome://extensions or edge://extensions.
export default defineConfig({
	modules: ["@wxt-dev/module-react"],
	manifest: {
		name: "Sense Companion",
		description: "Show what you are watching on Sense and Discord.",
		// nativeMessaging reaches the Discord helper (apps/sense-companion-host).
		// Discord refuses the extension's own websocket (4001 Invalid Origin).
		permissions: ["storage", "scripting", "activeTab", "nativeMessaging"],
		action: {
			default_title: "Sense Companion",
		},
		// The menu iframe is injected into the open tab. A stable URL is required
		// so the page can actually load the card.
		web_accessible_resources: [
			{
				resources: ["companion-menu.html"],
				matches: ["<all_urls>"],
			},
		],
		host_permissions: [
			"<all_urls>",
			"https://sense.fans/*",
			"https://cue-server-lac.vercel.app/*",
			"*://*.netflix.com/*",
			"*://netflix.com/*",
			"*://*.disneyplus.com/*",
			"*://*.hotstar.com/*",
			"*://*.primevideo.com/*",
			"*://primevideo.com/*",
			"*://*.amazon.com/*",
			"*://*.amazon.co.uk/*",
			"*://*.amazon.de/*",
			"*://*.amazon.co.jp/*",
			"*://*.amazon.ca/*",
			"*://*.amazon.com.au/*",
			"*://*.amazon.fr/*",
			"*://*.amazon.it/*",
			"*://*.amazon.es/*",
			"*://*.amazon.in/*",
			"*://*.amazon.com.br/*",
			"*://*.amazon.com.mx/*",
			"*://*.amazon.nl/*",
			"*://tv.apple.com/*",
			"*://play.hbomax.com/*",
			"*://play.max.com/*",
		],
	},
	vite: () => ({
		resolve: {
			alias: {
				// Vendored site scripts import the PreMiD helper by this package name.
				premid: fileURLToPath(
					new URL(
						"./vendor/premid-activities/premid/src/index.ts",
						import.meta.url,
					),
				),
			},
		},
	}),
	webExt: {
		disabled: true,
	},
});
