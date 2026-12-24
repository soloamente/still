"use client";

import {
	type ComponentPropsWithoutRef,
	createContext,
	type MouseEvent,
	useContext,
} from "react";

type SettingsSurfaceValue = {
	/** Desktop dialog, or a phone page. */
	isDialog: boolean;
	/** Shows a section without a server round trip. */
	openSection: (href: string) => void;
	scrollToTop: () => void;
};

export const SettingsSurfaceContext =
	createContext<SettingsSurfaceValue | null>(null);

export function useSettingsSurface(): SettingsSurfaceValue {
	const value = useContext(SettingsSurfaceContext);
	if (!value) {
		throw new Error("useSettingsSurface must be used inside SettingsSurface");
	}
	return value;
}

/** Link between settings sections. Still a real address, so new tabs work. */
export function SettingsSectionLink({
	href,
	children,
	...props
}: ComponentPropsWithoutRef<"a"> & { href: string }) {
	const { openSection } = useSettingsSurface();
	const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
		const wantsNewTab =
			event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
		if (wantsNewTab || event.button !== 0) return;
		event.preventDefault();
		openSection(href);
	};
	return (
		<a {...props} href={href} onClick={onClick}>
			{children}
		</a>
	);
}
