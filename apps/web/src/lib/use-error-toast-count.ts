import { useEffect, useState } from "react";

import { senseToaster, toastData } from "@/lib/toast";

function errorKeys(): string[] {
	return senseToaster
		.toasts()
		.filter((item) => item.type === "error")
		.map((item) => `${item.id}:${toastData(item).count}`);
}

/** Goes up each time an error toast arrives, or repeats, while mounted. */
export function useErrorToastCount(): number {
	const [count, setCount] = useState(0);
	useEffect(() => {
		let seen = new Set(errorKeys());
		return senseToaster.subscribe(() => {
			const keys = errorKeys();
			if (keys.some((key) => !seen.has(key))) setCount((n) => n + 1);
			seen = new Set(keys);
		});
	}, []);
	return count;
}
