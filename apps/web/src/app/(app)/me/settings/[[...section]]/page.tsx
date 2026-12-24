import type { Metadata } from "next";
import { redirect } from "next/navigation";

import {
	ME_ACCOUNT_NAV_ITEMS,
	ME_ACCOUNT_SETTINGS_HOME_HREF,
} from "@/lib/me-account-nav";

export const metadata: Metadata = { title: "Settings" };

/** Gives every section an address. The layout draws whichever one it names. */
export default async function SettingsSectionPage({
	params,
}: {
	params: Promise<{ section?: string[] }>;
}) {
	const { section } = await params;
	if (!section) return null;
	const href = `${ME_ACCOUNT_SETTINGS_HOME_HREF}/${section.join("/")}`;
	if (!ME_ACCOUNT_NAV_ITEMS.some((item) => item.href === href)) {
		redirect(ME_ACCOUNT_SETTINGS_HOME_HREF);
	}
	return null;
}
