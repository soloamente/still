import { redirect } from "next/navigation";

/** Legacy route: motion and sound moved into Appearance. */
export default function SettingsExperiencePage() {
	redirect("/me/settings/appearance");
}
