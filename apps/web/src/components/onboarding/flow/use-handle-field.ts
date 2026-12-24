"use client";

import { useEffect, useRef, useState } from "react";

import {
	HANDLE_RE,
	isOwnSavedHandle,
	normalizeHandleInput,
} from "@/lib/onboarding-handle";
import { onboardingHandleIdeas } from "@/lib/onboarding-profile-prefill";
import { fetchProfileHandleAvailable } from "@/lib/still-api-fetch";

export type HandleStatus =
	| "empty"
	| "invalid"
	| "checking"
	| "available"
	| "taken"
	/** The check itself failed. Saving still settles it. */
	| "unknown";

const CHECK_DELAY_MS = 250;
const IDEAS_DELAY_MS = 500;
const IDEAS_SHOWN = 3;

/** Whether the typed handle is free, as they type. */
export function useHandleStatus(
	handle: string,
	savedHandle: string,
): HandleStatus {
	const [checked, setChecked] = useState<{
		handle: string;
		status: HandleStatus;
	} | null>(null);
	const wanted = normalizeHandleInput(handle);
	const settled: HandleStatus | null = !wanted
		? "empty"
		: !HANDLE_RE.test(wanted)
			? "invalid"
			: isOwnSavedHandle(wanted, savedHandle)
				? "available"
				: null;

	useEffect(() => {
		if (settled) return;
		const abort = new AbortController();
		const timer = setTimeout(async () => {
			const status = await checkHandle(wanted, abort.signal);
			if (!abort.signal.aborted) setChecked({ handle: wanted, status });
		}, CHECK_DELAY_MS);
		return () => {
			clearTimeout(timer);
			abort.abort();
		};
	}, [settled, wanted]);

	return settled ?? (checked?.handle === wanted ? checked.status : "checking");
}

async function checkHandle(
	handle: string,
	signal: AbortSignal,
): Promise<HandleStatus> {
	try {
		const { data } = await fetchProfileHandleAvailable(handle, { signal });
		if (!data) return "unknown";
		return data.available ? "available" : "taken";
	} catch {
		return "unknown";
	}
}

/**
 * Free handles made from the name. The first one fills the field while the
 * person hasn't typed their own.
 */
export function useHandleIdeas({
	name,
	isUntouched,
	isNeeded,
	onSuggest,
}: {
	name: string;
	isUntouched: boolean;
	/** Look ideas up at all: the field is untouched, or theirs is taken. */
	isNeeded: boolean;
	onSuggest: (handle: string) => void;
}): string[] {
	const [ideas, setIdeas] = useState<string[]>([]);
	const suggest = useRef(onSuggest);
	useEffect(() => {
		suggest.current = onSuggest;
	});

	useEffect(() => {
		if (!isNeeded) return;
		const candidates = onboardingHandleIdeas(name);
		if (candidates.length === 0) {
			setIdeas([]);
			return;
		}
		const abort = new AbortController();
		const timer = setTimeout(async () => {
			const statuses = await Promise.all(
				candidates.map((idea) => checkHandle(idea, abort.signal)),
			);
			if (abort.signal.aborted) return;
			const free = candidates.filter((_, i) => statuses[i] === "available");
			setIdeas(free.slice(0, IDEAS_SHOWN));
			if (isUntouched && free[0]) suggest.current(free[0]);
		}, IDEAS_DELAY_MS);
		return () => {
			clearTimeout(timer);
			abort.abort();
		};
	}, [isNeeded, isUntouched, name]);

	return ideas;
}
