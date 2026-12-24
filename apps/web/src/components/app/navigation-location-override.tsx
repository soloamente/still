"use client";

import {
	createDevToolsInstrumentedPromise,
	NavigationPromisesContext,
	PathnameContext,
	ReadonlyURLSearchParams,
	SearchParamsContext,
} from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { type ReactNode, useContext, useMemo } from "react";

/**
 * Makes `usePathname` and `useSearchParams` below it report this address
 * instead of the browser's. Settings opens over a page and changes the address;
 * without this the page behind would drop its header and reset its filters.
 *
 * Next has no public API for it, so this is the only file that touches these
 * contexts. `NavigationPromisesContext` is what the hooks read in development.
 */
export function NavigationLocationOverride({
	pathname,
	searchParams,
	children,
}: {
	/** `null` leaves the real address in place. */
	pathname: string | null;
	searchParams: URLSearchParams | null;
	children: ReactNode;
}) {
	const realPathname = useContext(PathnameContext);
	const realSearchParams = useContext(SearchParamsContext);
	const realPromises = useContext(NavigationPromisesContext);

	const promises = useMemo(() => {
		if (!realPromises || pathname === null) return realPromises;
		return {
			...realPromises,
			pathname: createDevToolsInstrumentedPromise("usePathname", pathname),
			searchParams: createDevToolsInstrumentedPromise(
				"useSearchParams",
				new ReadonlyURLSearchParams(searchParams ?? undefined),
			),
		};
	}, [realPromises, pathname, searchParams]);

	return (
		<NavigationPromisesContext.Provider value={promises}>
			<PathnameContext.Provider value={pathname ?? realPathname}>
				<SearchParamsContext.Provider
					value={pathname === null ? realSearchParams : searchParams}
				>
					{children}
				</SearchParamsContext.Provider>
			</PathnameContext.Provider>
		</NavigationPromisesContext.Provider>
	);
}
