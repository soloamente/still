import { redirect } from "next/navigation";
import { Suspense } from "react";

type PageProps = {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Polar checkout success landing — matches the default Better Auth / Polar wizard URL.
 * Forwards patrons to /home with success query flags for the thank-you dialog.
 */
async function PolarCheckoutSuccessPageContent({
	searchParams,
}: PageProps): Promise<never> {
	const params = await searchParams;
	const destination = new URLSearchParams({
		checkout: "success",
	});

	const checkoutId = params.checkout_id;
	if (typeof checkoutId === "string" && checkoutId.length > 0) {
		destination.set("checkout_id", checkoutId);
	}

	redirect(`/home?${destination.toString()}`);
}

/** Cache Components: session / params are request data — stream them under `<Suspense>`. */
export default function PolarCheckoutSuccessPage(
	props: Parameters<typeof PolarCheckoutSuccessPageContent>[0],
) {
	return (
		<Suspense fallback={null}>
			<PolarCheckoutSuccessPageContent {...props} />
		</Suspense>
	);
}
