"use client";

import { MeCompanionPair } from "@/components/profile/me-companion-pair";
import { MeDiscordConnect } from "@/components/profile/me-discord-connect";
import { MeMusicConnect } from "@/components/profile/me-music-connect";
import { MeSteamConnect } from "@/components/profile/me-steam-connect";
import { MeSteamConnectNotice } from "@/components/profile/me-steam-connect-notice";
import {
	SettingsGroup,
	SettingsPage,
} from "@/components/profile/settings-rows";

/** Settings → Connections: Discord, Steam, music services and the browser extension. */
export function SettingsConnectionsSection() {
	return (
		<SettingsPage>
			<MeSteamConnectNotice />
			<SettingsGroup
				id="discord"
				title="Discord"
				description="Show what you're listening to or playing on your profile."
				className="p-3 sm:p-3 [&>:not(.discord-link-status)]:mx-2 sm:[&>:not(.discord-link-status)]:mx-3"
			>
				<MeDiscordConnect />
			</SettingsGroup>
			<SettingsGroup
				id="steam"
				title="Steam"
				description="Your Steam wishlist, library and reviews in Sense."
			>
				<MeSteamConnect />
			</SettingsGroup>
			<SettingsGroup
				id="music"
				title="Music"
				description="Your albums and recent plays in your music library."
			>
				<MeMusicConnect />
			</SettingsGroup>
			<SettingsGroup
				id="extension"
				title="Browser extension"
				description="Sense Companion logs what you stream and shows it on your profile."
			>
				<MeCompanionPair />
			</SettingsGroup>
		</SettingsPage>
	);
}
