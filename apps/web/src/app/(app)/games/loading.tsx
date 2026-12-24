import { HeroLobbyLoading } from "@/components/app/hero-lobby-loading";

/** Route loader for `/games` (overrides `(app)/loading.tsx`). */
export default function GamesLoading() {
	return <HeroLobbyLoading rail="posters" />;
}
