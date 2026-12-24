import { HeroLobbyLoading } from "@/components/app/hero-lobby-loading";

/** Route loader for `/home` (overrides `(app)/loading.tsx`). */
export default function HomeLoading() {
	return <HeroLobbyLoading rail="episodes" />;
}
