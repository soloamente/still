import type { Metadata } from "next";

import { CloseUpGame } from "@/components/close-up/close-up-game";

export const metadata: Metadata = {
	title: "Close-up",
	robots: { index: false, follow: false },
};

export default function CloseUpPage() {
	return (
		<div className="flex flex-1 flex-col rounded-3xl bg-card px-4 py-8 sm:px-8">
			<div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
				<header className="flex flex-col gap-1">
					<h1 className="font-semibold text-3xl">Close-up</h1>
					<p className="text-pretty text-muted-foreground">
						Name it from a detail. Each miss pulls the camera back.
					</p>
				</header>
				<CloseUpGame />
			</div>
		</div>
	);
}
