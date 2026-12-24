import { beforeEach, describe, expect, mock, test } from "bun:test";

type Reply = { data: unknown; error: { message?: string } | null };

let reply: Reply;
const checkout = mock(async (_input: unknown) => reply);
const portal = mock(async () => reply);

mock.module("@/lib/auth-client", () => ({
	authClient: { checkout, customer: { portal } },
}));
mock.module("@/lib/fetch-checkout-discount-client", () => ({
	fetchCheckoutDiscountClient: async () => ({
		discountId: null,
		eligible: false,
	}),
}));

const { openPolarCustomerPortal, startPolarCheckout } = await import(
	"./polar-checkout"
);

/** The auth client hands failures back instead of throwing them. */
describe("Polar errors reach the person", () => {
	beforeEach(() => {
		reply = { data: { url: "https://polar.sh" }, error: null };
	});

	test("checkout resolves when Polar answers with a page", async () => {
		await startPolarCheckout("attuned-yearly");
		expect(checkout).toHaveBeenCalledWith({ slug: "attuned-yearly" });
	});

	test("a failed checkout throws copy we wrote, not the server's", async () => {
		reply = { data: null, error: { message: "Checkout creation failed" } };
		await expect(startPolarCheckout("attuned-yearly")).rejects.toThrow(
			"Couldn't open checkout. Try again.",
		);
	});

	test("a failed billing portal throws too", async () => {
		reply = { data: null, error: { message: "Customer portal failed" } };
		await expect(openPolarCustomerPortal()).rejects.toThrow(
			"Couldn't open billing. Try again.",
		);
	});
});
