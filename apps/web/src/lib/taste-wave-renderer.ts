import type { WaveRgb } from "@/lib/taste-wave-model";

const MAX_DPR = 2;

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

// Lengths are CSS px. `uCenters.x` / `.y` are the x of the two portraits.
const FRAGMENT = `
precision highp float;
uniform vec2  uRes;
uniform float uDpr;
uniform vec2  uCenters;
uniform float uPortrait;  // portrait radius: ripples start at its rim
uniform float uFront;     // how far each wave has run from its portrait
uniform float uPhase;     // how far the ripples have travelled
uniform float uStrike;    // 0..1 light where the fronts meet
uniform float uReveal;    // 0..1 room cleared for the percentage
uniform float uDisorder;  // 0 a lattice, 1 broken water
uniform vec3  uColorA;
uniform vec3  uColorB;

const float WAVELENGTH = 17.0;
const float TAU = 6.2831853;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y) * 2.0 - 1.0;
}

void main() {
  vec2 at = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  float midY = uRes.y * 0.5;
  float midX = 0.5 * (uCenters.x + uCenters.y);
  float half_ = 0.5 * (uCenters.y - uCenters.x);

  float dA = distance(at, vec2(uCenters.x, midY));
  float dB = distance(at, vec2(uCenters.y, midY));

  // Each wave behind its own front, fading with the distance it has run.
  float inA = 1.0 - smoothstep(uFront - 10.0, uFront + 2.0, dA);
  float inB = 1.0 - smoothstep(uFront - 10.0, uFront + 2.0, dB);
  float ampA = inA * exp(-dA / (half_ * 1.15)) * smoothstep(uPortrait, uPortrait + 8.0, dA);
  float ampB = inB * exp(-dB / (half_ * 1.15)) * smoothstep(uPortrait, uPortrait + 8.0, dB);
  float both = inA * inB;

  // Disagreement only shows where the waves touch: it bends them and puts them out of step.
  float bend = uDisorder * both * 15.0;
  // Slow currents drift through both, so that even a perfect match sways like water.
  float drift = uPhase * 0.045;
  float sway = 2.4 * noise(at / 64.0 + vec2(drift, -0.6 * drift));
  float wA = dA + sway + bend * noise(at / 30.0 + vec2(3.1 + drift, 3.1 - 0.7 * drift));
  float wB = dB - sway + bend * noise(at / 23.0 + vec2(17.7 - 0.8 * drift, 17.7 + drift));
  float stepB = WAVELENGTH * (1.0 + 0.75 * uDisorder * both);
  float cA = cos(TAU * wA / WAVELENGTH - uPhase);
  float cB = cos(TAU * wB / stepB - uPhase);

  float ringA = pow(0.5 + 0.5 * cA, 2.6);
  float ringB = pow(0.5 + 0.5 * cB, 2.6);
  float alone = ringA * ampA + ringB * ampB;
  // Crest on crest adds up, crest on trough cancels: that is the pattern.
  float cross_ = pow(clamp(0.5 + 0.25 * (cA + cB), 0.0, 1.0), 3.2) * (ampA + ampB) * 1.5;
  float light = mix(alone, cross_, both);

  // By place, not by strength: past its front a wave has none, and would take the other colour.
  float share = 0.5 + 0.25 * (dA - dB) / half_;
  vec3 color = mix(uColorA, uColorB, smoothstep(0.2, 0.8, share));

  // The fronts themselves, brightest as they arrive, gone once they have crossed.
  float edge = 1.0 - smoothstep(half_ * 1.15, half_ * 1.9, uFront);
  float crestA = exp(-pow((dA - uFront) / 5.0, 2.0)) * edge;
  float crestB = exp(-pow((dB - uFront) / 5.0, 2.0)) * edge;
  color = mix(color, uColorA, crestA * (1.0 - both));
  color = mix(color, uColorB, crestB * (1.0 - both));
  light += (crestA + crestB) * 0.55;

  // The blow: a seam of light down the middle that widens as it fades.
  float seam = exp(-pow((at.x - midX) / mix(70.0, 9.0, uStrike), 2.0));
  light += seam * uStrike * 1.1;
  color = mix(color, vec3(1.0), clamp(seam * uStrike, 0.0, 1.0) * 0.85);

  // Keep the number readable, and let the pattern die before the stage's edges.
  vec2 hole = (at - vec2(midX, midY)) / vec2(88.0, 46.0);
  light *= mix(1.0, smoothstep(0.55, 1.5, length(hole)), uReveal);
  float v = abs(at.y - midY) / midY;
  light *= 1.0 - smoothstep(0.45, 1.0, v);
  light *= smoothstep(0.0, 58.0, at.x) * smoothstep(0.0, 58.0, uRes.x - at.x);

  float alpha = clamp(light, 0.0, 1.0);
  gl_FragColor = vec4(color * alpha, alpha);
}`;

const UNIFORMS = [
	"uRes",
	"uDpr",
	"uCenters",
	"uPortrait",
	"uFront",
	"uPhase",
	"uStrike",
	"uReveal",
	"uDisorder",
	"uColorA",
	"uColorB",
] as const;

export interface TasteWaveScene {
	width: number;
	height: number;
	/** Horizontal centres of the two portraits, CSS px. */
	centers: [number, number];
	portraitRadius: number;
	/** Distance each front has run, CSS px. */
	front: number;
	phase: number;
	strike: number;
	reveal: number;
	disorder: number;
	colors: [WaveRgb, WaveRgb];
}

export interface TasteWaveRenderer {
	draw(scene: TasteWaveScene): void;
	destroy(): void;
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
	const shader = gl.createShader(type);
	if (!shader) throw new Error("Couldn't create a shader");
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
		throw new Error(gl.getShaderInfoLog(shader) ?? "Shader did not compile");
	}
	return shader;
}

/** Null when the browser has no WebGL; the stage then shows portraits and number only. */
export function createTasteWaveRenderer(
	canvas: HTMLCanvasElement,
): TasteWaveRenderer | null {
	const gl = canvas.getContext("webgl", {
		alpha: true,
		antialias: false,
		premultipliedAlpha: true,
	});
	if (!gl) return null;

	const program = gl.createProgram();
	gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
	gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		throw new Error(gl.getProgramInfoLog(program) ?? "Program did not link");
	}
	// biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram, not a React hook.
	gl.useProgram(program);

	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	// One triangle that covers the whole canvas.
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([-1, -1, 3, -1, -1, 3]),
		gl.STATIC_DRAW,
	);
	const position = gl.getAttribLocation(program, "aPos");
	gl.enableVertexAttribArray(position);
	gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

	const at = Object.fromEntries(
		UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
	) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;

	return {
		draw(scene) {
			const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
			const width = Math.round(scene.width * dpr);
			const height = Math.round(scene.height * dpr);
			if (canvas.width !== width || canvas.height !== height) {
				canvas.width = width;
				canvas.height = height;
				gl.viewport(0, 0, width, height);
			}
			gl.uniform2f(at.uRes, scene.width, scene.height);
			gl.uniform1f(at.uDpr, dpr);
			gl.uniform2f(at.uCenters, scene.centers[0], scene.centers[1]);
			gl.uniform1f(at.uPortrait, scene.portraitRadius);
			gl.uniform1f(at.uFront, scene.front);
			gl.uniform1f(at.uPhase, scene.phase);
			gl.uniform1f(at.uStrike, scene.strike);
			gl.uniform1f(at.uReveal, scene.reveal);
			gl.uniform1f(at.uDisorder, scene.disorder);
			gl.uniform3f(at.uColorA, ...scene.colors[0]);
			gl.uniform3f(at.uColorB, ...scene.colors[1]);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		},
		destroy() {
			gl.getExtension("WEBGL_lose_context")?.loseContext();
		},
	};
}
