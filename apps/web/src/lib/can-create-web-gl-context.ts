import { probeWebGl } from "@/lib/detect-software-gpu-rendering";

/**
 * Probe whether this browser can create a WebGL context at all.
 * Used before mounting decorative WebGL (img-fx, MetalFx) so sandboxed
 * / broken-GPU hosts never throw into the console. Cached per session
 * (`probeWebGl`).
 */
export function canCreateWebGlContext(): boolean {
	return probeWebGl()?.available ?? false;
}
