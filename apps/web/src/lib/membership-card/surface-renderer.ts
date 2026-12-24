import type { MembershipPattern, MembershipStock } from "./stock";
import {
	SURFACE_FRAGMENT,
	SURFACE_UNIFORMS,
	SURFACE_VERTEX,
} from "./surface-shader";
import { drawSurfaceType, type SurfaceTypeLine } from "./surface-type";

const MAX_DPR = 2;
const MARK_TEXTURE_SIZE = 256;
/** The numbers `heightOf` in the shader switches on. */
const PATTERN_INDEX: Record<MembershipPattern, number> = {
	contours: 0,
	ripples: 1,
	strings: 2,
	rosette: 3,
};

export interface SurfaceSize {
	width: number;
	height: number;
	radius: number;
}

export interface SurfaceMark {
	x: number;
	y: number;
	size: number;
	letter: string;
	fontFamily: string;
}

export interface SurfaceLight {
	/** Where the light lands, CSS px from the card's top left. */
	x: number;
	y: number;
	/** 0 at rest, 1 with a pointer over the card. */
	lit: number;
	tiltX: number;
	tiltY: number;
	press: { x: number; y: number; age: number } | null;
}

export const RESTING_LIGHT: SurfaceLight = {
	x: 0,
	y: 0,
	lit: 0,
	tiltX: 0,
	tiltY: 0,
	press: null,
};

export interface SurfaceRenderer {
	resize(size: SurfaceSize): void;
	setStock(stock: MembershipStock, seed: [number, number]): void;
	setMark(mark: SurfaceMark): void;
	/** Call after `resize`: the type is drawn at the size of the card. */
	setType(lines: readonly SurfaceTypeLine[]): void;
	draw(light: SurfaceLight): void;
	destroy(): void;
}

function hexToRgb(hex: string): [number, number, number] {
	const value = Number.parseInt(hex.slice(1), 16);
	return [
		((value >> 16) & 255) / 255,
		((value >> 8) & 255) / 255,
		(value & 255) / 255,
	];
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
	const shader = gl.createShader(type);
	if (!shader) throw new Error("Couldn't create a shader");
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
		throw new Error(gl.getShaderInfoLog(shader) ?? "Shader did not compile");
	}
	return shader;
}

function link(gl: WebGL2RenderingContext): WebGLProgram {
	const program = gl.createProgram();
	gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, SURFACE_VERTEX));
	gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, SURFACE_FRAGMENT));
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		throw new Error(gl.getProgramInfoLog(program) ?? "Program did not link");
	}
	return program;
}

/** The letter as white on black, for the foil and the hidden mark. */
function drawMark(letter: string, fontFamily: string): HTMLCanvasElement {
	const canvas = document.createElement("canvas");
	canvas.width = MARK_TEXTURE_SIZE;
	canvas.height = MARK_TEXTURE_SIZE;
	const context = canvas.getContext("2d");
	if (!context) return canvas;
	context.fillStyle = "#000";
	context.fillRect(0, 0, MARK_TEXTURE_SIZE, MARK_TEXTURE_SIZE);
	context.fillStyle = "#fff";
	context.font = `600 ${MARK_TEXTURE_SIZE * 1.18}px ${fontFamily}`;
	context.textAlign = "center";
	const box = context.measureText(letter);
	const middle =
		(box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
	context.fillText(
		letter,
		MARK_TEXTURE_SIZE / 2,
		MARK_TEXTURE_SIZE / 2 + middle,
	);
	return canvas;
}

/** Null when the browser can't do it; the card then shows its plain CSS print. */
export function createSurfaceRenderer(
	canvas: HTMLCanvasElement,
): SurfaceRenderer | null {
	const gl = canvas.getContext("webgl2", {
		alpha: false,
		antialias: false,
		depth: false,
	});
	if (!gl) return null;

	let program: WebGLProgram;
	try {
		program = link(gl);
	} catch (error) {
		console.error("Membership card surface failed to start", error);
		gl.getExtension("WEBGL_lose_context")?.loseContext();
		return null;
	}

	// biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram, not a hook
	gl.useProgram(program);
	const at = Object.fromEntries(
		SURFACE_UNIFORMS.map((name) => [
			name,
			gl.getUniformLocation(program, name),
		]),
	) as Record<(typeof SURFACE_UNIFORMS)[number], WebGLUniformLocation | null>;

	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([-1, -1, 3, -1, -1, 3]),
		gl.STATIC_DRAW,
	);
	const position = gl.getAttribLocation(program, "aPos");
	gl.enableVertexAttribArray(position);
	gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

	const markTexture = gl.createTexture();
	const typeTexture = gl.createTexture();
	gl.uniform1i(at.uMarkTexture, 0);
	gl.uniform1i(at.uTypeTexture, 1);
	let size = { width: 1, height: 1, dpr: 1 };

	return {
		resize({ width, height, radius }) {
			const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
			size = { width, height, dpr };
			canvas.width = Math.round(width * dpr);
			canvas.height = Math.round(height * dpr);
			gl.viewport(0, 0, canvas.width, canvas.height);
			gl.uniform2f(at.uRes, width, height);
			gl.uniform1f(at.uDpr, dpr);
			gl.uniform1f(at.uRadius, radius);
		},
		setStock(stock, seed) {
			gl.uniform3f(at.uFrom, ...hexToRgb(stock.from));
			gl.uniform3f(at.uTo, ...hexToRgb(stock.to));
			gl.uniform3f(at.uFoil, ...hexToRgb(stock.foil));
			gl.uniform3f(at.uInk, ...hexToRgb(stock.ink));
			gl.uniform1i(at.uPattern, PATTERN_INDEX[stock.pattern]);
			gl.uniform1f(at.uFilm, stock.film);
			gl.uniform1f(at.uBrushed, stock.brushed);
			gl.uniform2f(at.uSeed, ...seed);
		},
		setMark({ x, y, size, letter, fontFamily }) {
			gl.activeTexture(gl.TEXTURE0);
			gl.bindTexture(gl.TEXTURE_2D, markTexture);
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				gl.RGBA,
				gl.RGBA,
				gl.UNSIGNED_BYTE,
				drawMark(letter, fontFamily),
			);
			gl.generateMipmap(gl.TEXTURE_2D);
			gl.texParameteri(
				gl.TEXTURE_2D,
				gl.TEXTURE_MIN_FILTER,
				gl.LINEAR_MIPMAP_LINEAR,
			);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			gl.uniform4f(at.uMark, x, y, size, 1);
		},
		setType(lines) {
			gl.activeTexture(gl.TEXTURE1);
			gl.bindTexture(gl.TEXTURE_2D, typeTexture);
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				gl.RGBA,
				gl.RGBA,
				gl.UNSIGNED_BYTE,
				drawSurfaceType(lines, size),
			);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		},
		draw({ x, y, lit, tiltX, tiltY, press }) {
			gl.uniform2f(at.uLight, x, y);
			gl.uniform1f(at.uLit, lit);
			gl.uniform2f(at.uTilt, tiltX, tiltY);
			gl.uniform3f(
				at.uPress,
				press?.x ?? 0,
				press?.y ?? 0,
				press ? press.age : -1,
			);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		},
		destroy() {
			gl.getExtension("WEBGL_lose_context")?.loseContext();
		},
	};
}
