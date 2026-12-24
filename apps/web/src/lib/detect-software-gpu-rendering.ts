/**
 * One WebGL probe per page session, shared by `detectSoftwareGpuRendering` and
 * `canCreateWebGlContext`.
 *
 * Creating a WebGL context costs tens of milliseconds and browsers cap how
 * many stay alive. The probes run from hooks that mount once per component
 * (`SenseLiquid` sits in every poster tile's radial toolkit), so an uncached
 * probe built ~20 contexts on each lobby mount — ~140ms inside the commit that
 * starts the poster ↔ detail morph, plus `webglcontextlost` churn. The GPU does
 * not change during a session, so the answer is computed once and the probe
 * context is released straight away.
 */
type WebGlProbe = {
	/** A WebGL context could be created. */
	available: boolean;
	/** Software renderer (SwiftShader, llvmpipe…) or no WebGL at all. */
	software: boolean;
};

let cachedProbe: WebGlProbe | undefined;

function runWebGlProbe(): WebGlProbe {
	try {
		const canvas = document.createElement("canvas");
		const gl = (canvas.getContext("webgl") ??
			canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
		if (!gl || typeof gl !== "object") {
			return { available: false, software: true };
		}

		let software = false;
		const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
		if (debugInfo) {
			const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
			software =
				typeof renderer === "string" &&
				/swiftshader|llvmpipe|software|microsoft basic render|mesa offscreen/i.test(
					renderer,
				);
		}
		// Free the context now instead of waiting for GC.
		gl.getExtension("WEBGL_lose_context")?.loseContext();
		return { available: true, software };
	} catch {
		return { available: false, software: false };
	}
}

export function probeWebGl(): WebGlProbe | null {
	if (typeof document === "undefined") return null;
	cachedProbe ??= runWebGlProbe();
	return cachedProbe;
}

/**
 * Detect software WebGL renderers (SwiftShader, llvmpipe, etc.) — common when the
 * browser disables hardware acceleration or the machine has no usable GPU.
 */
export function detectSoftwareGpuRendering(): boolean {
	return probeWebGl()?.software ?? false;
}
