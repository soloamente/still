"use client";

import { musicRequest } from "./music-client";

const SCRIPT_URL = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";

type MusicKitApi = {
	configure: (options: {
		developerToken: string;
		app: { name: string; build: string };
	}) => Promise<{ authorize: () => Promise<string> }>;
};

let loading: Promise<MusicKitApi> | null = null;

function loadMusicKit(): Promise<MusicKitApi> {
	loading ??= new Promise<MusicKitApi>((resolve, reject) => {
		const script = document.createElement("script");
		script.src = SCRIPT_URL;
		script.async = true;
		const fail = () => {
			loading = null;
			reject(new Error("MusicKit did not load"));
		};
		script.onerror = fail;
		document.addEventListener(
			"musickitloaded",
			() => {
				const api = (window as { MusicKit?: MusicKitApi }).MusicKit;
				if (api) resolve(api);
				else fail();
			},
			{ once: true },
		);
		document.head.append(script);
	});
	return loading;
}

/** Apple's own sign-in window. Sense only ever gets the token Apple hands back. */
export async function authorizeAppleMusic(): Promise<string> {
	const [{ token }, musicKit] = await Promise.all([
		musicRequest<{ token: string }>("apple/developer-token"),
		loadMusicKit(),
	]);
	const instance = await musicKit.configure({
		developerToken: token,
		app: { name: "Sense", build: "1" },
	});
	return instance.authorize();
}
