import { useCallback, useEffect, useRef } from "react";

/**
 * For a form whose failed save offers Retry from a toast. While `key` is still
 * the open form, returns its latest `run`, so Retry sends what is in the form
 * now. Returns `null` once that form has closed or shows something else.
 */
export function useLatestFormRun<Key extends object, Run>(
	key: Key | null,
	run: Run,
): (key: Key) => Run | null {
	const latest = useRef<{ key: Key | null; run: Run } | null>(null);
	useEffect(() => {
		latest.current = { key, run };
		return () => {
			latest.current = null;
		};
	});
	return useCallback(
		(wanted: Key) =>
			latest.current?.key === wanted ? latest.current.run : null,
		[],
	);
}
