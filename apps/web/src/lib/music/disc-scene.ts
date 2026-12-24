import {
	CylinderGeometry,
	Group,
	LinearFilter,
	LinearMipmapLinearFilter,
	Mesh,
	PerspectiveCamera,
	PlaneGeometry,
	RingGeometry,
	Scene,
	ShaderMaterial,
	SRGBColorSpace,
	Texture,
	Vector3,
	WebGLRenderer,
} from "three";

const MAX_PIXEL_RATIO = 2;
/** Camera distance in disc widths: close enough that turned discs look deep. */
const CAMERA_DISTANCE = 2.1;
/** Share of the radius. A real disc is thinner; this reads as solid on screen. */
const HOLE = 0.125;
const THICKNESS = 0.03;
const TURN = 0.92;
const ROLL_PER_STEP = 0.62;
const SPIN_SPEED = 1.9;
const POINTER_YAW = 0.2;
const POINTER_PITCH = 0.14;
const ENTER_MS = 1100;
const SWAP_MS = 1000;
/** Discs either side of the centre that load their artwork. */
const REACH = 4;
const REST_MS = 350;
const TAU = Math.PI * 2;

export type DiscArt = { small: string; large: string };

export type DiscScene = {
	/** Which disc is in the middle, in discs: 2.5 is halfway from 2 to 3. */
	setPosition(position: number): void;
	setSpinning(index: number | null): void;
	/** Prints another cover on one disc. Null leaves it bare. */
	setCover(index: number, art: DiscArt | null): void;
	/** The song changed: the disc rolls out on the left, a new one in from the right. */
	swap(index: number, art: DiscArt | null): void;
	/** -1 to 1 each way, from the middle of the row. */
	setPointer(x: number, y: number): void;
	setVisible(isVisible: boolean): void;
	/** Sizes in CSS pixels. `pitch` is the distance between two discs. */
	resize(size: {
		width: number;
		height: number;
		disc: number;
		pitch: number;
	}): void;
	dispose(): void;
};

const VERTEX = /* glsl */ `
	varying vec2 vDisc;
	varying float vDepth;
	varying vec3 vWorld;
	varying vec3 vRight;
	varying vec3 vUp;
	void main() {
		vDisc = position.xy;
		vDepth = position.z;
		vec4 world = modelMatrix * vec4(position, 1.0);
		vWorld = world.xyz;
		vRight = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
		vUp = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
		gl_Position = projectionMatrix * viewMatrix * world;
	}
`;

/** Shared by the face and the edge: two lights that stay put while discs turn. */
const LIGHTING = /* glsl */ `
	uniform float uDim;
	uniform vec3 uLightA;
	uniform vec3 uLightB;
	varying vec2 vDisc;
	varying float vDepth;
	varying vec3 vWorld;
	varying vec3 vRight;
	varying vec3 vUp;

	float shine(vec3 normal, vec3 view, float power) {
		vec3 a = normalize(normalize(uLightA) + view);
		vec3 b = normalize(normalize(uLightB) + view);
		return pow(max(dot(normal, a), 0.0), power)
			+ 0.6 * pow(max(dot(normal, b), 0.0), power);
	}
`;

/**
 * A pressed CD, from the hole out: clear plastic with a raised stacking ring,
 * the mirror band with its code, the printed side, and a bevelled clear rim.
 * Light runs along the grooves in streaks and breaks into colour.
 */
const FRAGMENT = /* glsl */ `
	uniform sampler2D uArt;
	uniform float uReady;
	${LIGHTING}

	const float CLEAR = 0.262;
	const float MIRROR = 0.322;
	const float RIM = 0.978;

	vec3 spectrum(float t) {
		return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
	}

	float band(float r, float from, float to) {
		float aa = fwidth(r);
		return smoothstep(from - aa, from + aa, r)
			* (1.0 - smoothstep(to - aa, to + aa, r));
	}

	// How far a raised ring leans outwards here.
	float ridge(float r, float at, float width) {
		float d = (r - at) / width;
		return d * exp(-d * d) * 2.2;
	}

	vec2 streaks(vec3 light, vec3 view, vec3 radial, vec3 tangent) {
		vec3 halfway = normalize(normalize(light) + view);
		float along = dot(halfway, tangent);
		float line = max(0.0, 1.0 - along * along);
		return vec2(pow(line, 260.0) + 0.22 * pow(line, 36.0), dot(halfway, radial));
	}

	void main() {
		float r = length(vDisc);
		vec2 dir = vDisc / max(r, 0.0001);
		vec3 radial = normalize(vRight * dir.x + vUp * dir.y);
		vec3 tangent = normalize(vRight * -dir.y + vUp * dir.x);
		vec3 face = normalize(cross(vRight, vUp));
		vec3 view = normalize(cameraPosition - vWorld);

		float clear = band(r, 0.0, CLEAR);
		float mirror = band(r, CLEAR, MIRROR);
		float print = band(r, MIRROR, RIM);
		float rim = smoothstep(RIM - fwidth(r), RIM + fwidth(r), r);

		// Shape: rings moulded into the hub, a rounded hole and the outer bevel.
		float lean = ridge(r, 0.226, 0.013)
			+ 0.5 * ridge(r, 0.178, 0.006)
			+ 0.35 * ridge(r, MIRROR, 0.004)
			- 1.3 * (1.0 - smoothstep(0.125, 0.139, r))
			+ 1.5 * smoothstep(RIM, 1.0, r);
		vec3 normal = normalize(face + radial * lean);
		float gloss = shine(normal, view, 70.0);
		float fresnel = pow(1.0 - max(dot(normal, view), 0.0), 3.0);

		vec2 a = streaks(uLightA, view, radial, tangent);
		vec2 b = streaks(uLightB, view, radial, tangent);
		// Grooves too fine to draw one by one fade out instead of flickering.
		float turns = r * 210.0;
		float groove = 0.5 + 0.5 * cos(6.28318 * turns);
		groove = mix(groove, 0.5, smoothstep(0.25, 0.7, fwidth(turns)));
		vec3 rainbow = a.x * spectrum(a.y * 2.4 + r * 0.9)
			+ 0.7 * b.x * spectrum(b.y * 2.4 + r * 0.9 + 0.4);
		vec3 streak = vec3(a.x + 0.7 * b.x);

		// Under the print is bare metal: what shows before the cover is here.
		vec3 metal = vec3(0.34, 0.35, 0.37) + 0.3 * streak + 0.62 * rainbow;
		metal *= 0.86 + 0.28 * groove;
		vec3 art = texture2D(uArt, vDisc * 0.5 + 0.5).rgb;
		vec3 lacquer = art * (0.9 + 0.2 * groove * streak)
			+ 0.13 * streak * (0.7 + 0.6 * groove) + 0.2 * rainbow;
		vec3 color = mix(metal, lacquer, uReady) * print;

		// The code pressed into the mirror band turns with the disc.
		float turn = atan(vDisc.y, vDisc.x) / 6.28318 + 0.5;
		float cell = turn * 150.0;
		float bar = step(0.42, fract(sin(floor(cell) * 91.7) * 437.5));
		float code = bar * step(0.3, turn) * step(turn, 0.46)
			* band(r, 0.281, 0.303)
			* (1.0 - smoothstep(0.3, 1.0, fwidth(cell)));
		vec3 chrome = vec3(0.5, 0.51, 0.53) + 0.5 * streak + 0.3 * rainbow;
		color += chrome * (1.0 - 0.6 * code) * mirror;

		vec3 plastic = vec3(0.6, 0.62, 0.65) + gloss * 0.75 + fresnel * 0.4;
		color += plastic * (clear + rim);
		color += gloss * 0.1 * print;

		// Clear plastic shows more where it bends or catches light.
		float glass = clamp(0.2 + abs(lean) * 0.22 + gloss * 0.7 + fresnel, 0.0, 1.0);
		float alpha = print + mirror + clear * glass + rim * max(glass, 0.55);
		alpha = clamp(alpha, 0.0, 1.0);
		gl_FragColor = vec4(color / max(print + mirror + clear + rim, 0.001) * uDim, alpha);
		#include <colorspace_fragment>
	}
`;

/** The thin side of the disc: clear, with a bright line where the layers meet. */
const EDGE_FRAGMENT = /* glsl */ `
	${LIGHTING}
	void main() {
		vec2 dir = normalize(vDisc);
		vec3 normal = normalize(vRight * dir.x + vUp * dir.y);
		vec3 view = normalize(cameraPosition - vWorld);
		float layer = smoothstep(0.35, 0.0, abs(vDepth / ${THICKNESS.toFixed(3)} - 0.18));
		float gloss = shine(normal, view, 9.0);
		vec3 color = vec3(0.3, 0.32, 0.35) + layer * 0.3 + gloss * 0.7;
		gl_FragColor = vec4(color * uDim, 0.72 + 0.28 * min(gloss + layer, 1.0));
		#include <colorspace_fragment>
	}
`;

const SHADOW_FRAGMENT = /* glsl */ `
	uniform float uStrength;
	varying vec2 vDisc;
	void main() {
		float r = length(vDisc) * 1.22;
		gl_FragColor = vec4(0.0, 0.0, 0.0, uStrength * smoothstep(1.2, 0.82, r));
	}
`;

type Disc = {
	index: number;
	/** Turned towards the middle; the disc spins inside it. */
	stand: Group;
	face: Group;
	material: ShaderMaterial;
	shadow: ShaderMaterial;
	edge: ShaderMaterial;
	texture: Texture | null;
	size: "none" | "small" | "large";
	loading: "small" | "large" | null;
	spin: number;
	/** CSS pixels from its place in the row, while it rolls in or out. */
	travel: number;
	meshes: Mesh[];
};

const smooth = (t: number) => 1 - (1 - t) ** 4;
const easeInOut = (t: number) =>
	t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;

async function loadArt(url: string, signal: AbortSignal): Promise<ImageBitmap> {
	const response = await fetch(url, { signal });
	if (!response.ok) throw new Error(`cover ${response.status}`);
	// Decoded off the main thread, already the way up WebGL wants it.
	return createImageBitmap(await response.blob(), {
		imageOrientation: "flipY",
	});
}

/** A row of discs with album art printed on them. Draws only while something moves. */
export function createDiscScene({
	canvas,
	covers: startCovers,
	position: startPosition,
	isStill,
	onFirstArt,
	onLost,
}: {
	canvas: HTMLCanvasElement;
	covers: (DiscArt | null)[];
	position: number;
	/** Reduced motion: no entrance, no spinning, no leaning to the pointer. */
	isStill: boolean;
	onFirstArt: () => void;
	onLost: () => void;
}): DiscScene {
	const renderer = new WebGLRenderer({
		canvas,
		antialias: true,
		alpha: true,
		powerPreference: "high-performance",
	});
	renderer.setClearColor(0x000000, 0);
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
	const scene = new Scene();
	const camera = new PerspectiveCamera(30, 1, 1, 10_000);

	let covers = [...startCovers];
	const faceShape = new RingGeometry(HOLE, 1, 128, 1);
	const edgeShape = new CylinderGeometry(1, 1, THICKNESS, 128, 1, true);
	edgeShape.rotateX(Math.PI / 2);
	const shadowShape = new PlaneGeometry(2.4, 2.4);
	const lightA = new Vector3(-0.5, 0.9, 1.1);
	const lightB = new Vector3(0.8, -0.5, 1.3);

	function makeDisc(index: number): Disc {
		const material = new ShaderMaterial({
			vertexShader: VERTEX,
			fragmentShader: FRAGMENT,
			transparent: true,
			uniforms: {
				uArt: { value: null },
				uReady: { value: 0 },
				uDim: { value: 1 },
				uLightA: { value: lightA },
				uLightB: { value: lightB },
			},
		});
		const side = new ShaderMaterial({
			vertexShader: VERTEX,
			fragmentShader: EDGE_FRAGMENT,
			transparent: true,
			uniforms: {
				uDim: material.uniforms.uDim,
				uLightA: { value: lightA },
				uLightB: { value: lightB },
			},
		});
		const shadow = new ShaderMaterial({
			vertexShader: VERTEX,
			fragmentShader: SHADOW_FRAGMENT,
			transparent: true,
			depthWrite: false,
			uniforms: { uStrength: { value: 0.4 } },
		});
		const shade = new Mesh(shadowShape, shadow);
		shade.position.set(0, -0.05, -0.06);
		const front = new Mesh(faceShape, material);
		front.position.z = THICKNESS / 2;
		const edge = new Mesh(edgeShape, side);
		const face = new Group();
		face.add(front);
		const stand = new Group();
		stand.add(shade, edge, face);
		scene.add(stand);
		return {
			index,
			stand,
			face,
			material,
			shadow,
			edge: side,
			texture: null,
			size: "none",
			loading: null,
			spin: 0,
			travel: 0,
			meshes: [shade, edge, front],
		};
	}
	const discs = covers.map((_, index) => makeDisc(index));
	/** The disc of the last song. Kept, so the next change can use it again. */
	let leaving: Disc | null = null;
	let swap: { index: number; startedAt: number; from: number } | null = null;

	const abort = new AbortController();
	let position = startPosition;
	let spinning: number | null = null;
	let isVisible = true;
	let isDisposed = false;
	let hasSize = false;
	let disc = 1;
	let pitch = 1;
	let width = 1;
	let frame = 0;
	let lastTime = 0;
	let enteredAt: number | null = isStill ? 0 : null;
	const pointer = { x: 0, y: 0, toX: 0, toY: 0 };
	let hasArt = false;
	let restTimer: ReturnType<typeof setTimeout> | undefined;

	function wake(): void {
		if (frame || !isVisible || isDisposed || !hasSize) return;
		lastTime = performance.now();
		frame = requestAnimationFrame(draw);
	}

	/** Shows the row once the middle disc has its print, or won't get one. */
	function settleArt(target: Disc): void {
		if (hasArt || target.index !== Math.round(position)) return;
		hasArt = true;
		onFirstArt();
	}

	function load(target: Disc, size: "small" | "large"): void {
		const cover = covers[target.index];
		if (!cover) {
			settleArt(target);
			return;
		}
		if (target.loading || target.size === size) return;
		target.loading = size;
		loadArt(cover[size], abort.signal)
			.then((bitmap) => {
				// The song may have changed while this one loaded.
				if (isDisposed || covers[target.index] !== cover) return bitmap.close();
				const texture = new Texture(bitmap);
				texture.colorSpace = SRGBColorSpace;
				texture.flipY = false;
				texture.minFilter = LinearMipmapLinearFilter;
				texture.magFilter = LinearFilter;
				texture.anisotropy = 8;
				texture.needsUpdate = true;
				renderer.initTexture(texture);
				bitmap.close();
				target.texture?.dispose();
				target.texture = texture;
				target.material.uniforms.uArt.value = texture;
				target.size = size;
				target.loading = null;
				settleArt(target);
				loadNearby();
				wake();
			})
			.catch((error: unknown) => {
				// `loading` stays set, so a cover that failed isn't asked for again.
				if (isDisposed) return;
				console.warn("[music] disc art failed", error);
				settleArt(target);
				wake();
			});
	}

	function loadNearby(): void {
		for (const target of discs) {
			const away = Math.abs(target.index - position);
			if (target.size === "none" && away <= REACH) load(target, "small");
		}
		// The big picture costs a frame to upload, so it waits until the row rests.
		clearTimeout(restTimer);
		restTimer = setTimeout(() => {
			const centred = discs[Math.round(position)];
			if (centred?.size === "small") load(centred, "large");
		}, REST_MS);
	}

	/** Places one disc. Returns whether it is still moving by itself. */
	function place(target: Disc, enter: number, dt: number): boolean {
		const offset = target.index - position;
		// They roll in from the right, the far ones last.
		const late = (1 - enter) * (1.4 + Math.max(0, offset) * 0.5);
		const d = offset + late;
		const near = Math.max(-1, Math.min(1, d));
		const away = Math.abs(d);
		const { stand, face, material } = target;
		stand.visible = away < 4.5;
		if (!stand.visible) return false;

		const depth = Math.min(away, 1) * 0.42 + Math.max(0, away - 1) * 0.3;
		stand.position.set(d * pitch, 0, -depth * disc);
		stand.scale.setScalar(disc / 2);
		stand.rotation.set(
			pointer.y * POINTER_PITCH * (1 - Math.min(away, 1) * 0.6),
			-near * TURN + pointer.x * POINTER_YAW * (1 - Math.min(away, 1) * 0.6),
			0,
		);
		if (target.travel !== 0) {
			// Passes in front of its neighbours.
			stand.position.x += target.travel;
			stand.position.z +=
				disc * 0.14 * Math.min(1, Math.abs(target.travel) / (disc * 0.4));
		}
		for (const mesh of target.meshes) {
			mesh.renderOrder = target.travel === 0 ? -Math.round(away * 100) : 100;
		}

		let isMoving = false;
		if (spinning === target.index && !isStill) {
			target.spin = (target.spin + dt * SPIN_SPEED) % TAU;
			isMoving = true;
		} else if (target.spin !== 0) {
			// Carries on to upright, so the art always comes to rest readable.
			const left = TAU - target.spin;
			target.spin += Math.max(left * Math.min(1, dt * 3.2), dt * 0.05);
			if (isStill || TAU - target.spin < 0.002) target.spin = 0;
			else isMoving = true;
		}
		// Rolls as far as it travels, so it lands upright.
		const roll = target.travel / (disc / 2);
		face.rotation.z = -d * ROLL_PER_STEP - target.spin - roll;

		const { uReady, uDim } = material.uniforms;
		uDim.value = 1 - Math.min(away, 2.5) * 0.2;
		const hasPrint = target === leaving || covers[target.index];
		const ready = target.texture && hasPrint ? 1 : 0;
		if (uReady.value !== ready) {
			const step = isStill ? 1 : dt * 3;
			uReady.value =
				ready > uReady.value
					? Math.min(1, uReady.value + step)
					: Math.max(0, uReady.value - step);
			isMoving = true;
		}
		return isMoving;
	}

	/** Moves both discs of a song change. Returns whether they are still going. */
	function rollSwap(now: number): boolean {
		if (!swap) return false;
		const progress = Math.min(1, (now - swap.startedAt) / SWAP_MS);
		const distance = width / 2 + disc;
		const gone = easeInOut(progress);
		const entering = discs[swap.index];
		if (entering) entering.travel = distance * (1 - gone);
		if (leaving) {
			leaving.travel = swap.from - (distance + swap.from) * gone;
		}
		if (progress < 1) return true;
		if (leaving) leaving.stand.visible = false;
		swap = null;
		return false;
	}

	function draw(now: number): void {
		frame = 0;
		const dt = Math.min(0.05, Math.max(0, now - lastTime) / 1000);
		lastTime = now;
		if (enteredAt === null && hasArt) enteredAt = now;
		const progress =
			enteredAt === null ? 0 : Math.min(1, (now - enteredAt) / ENTER_MS);
		const ease = 1 - Math.exp(-dt * 7);
		pointer.x += (pointer.toX - pointer.x) * ease;
		pointer.y += (pointer.toY - pointer.y) * ease;
		const isLeaning =
			Math.abs(pointer.toX - pointer.x) + Math.abs(pointer.toY - pointer.y) >
			0.002;

		let isMoving = isLeaning || (enteredAt !== null && progress < 1);
		const enter = isStill ? 1 : smooth(progress);
		if (rollSwap(now)) isMoving = true;
		for (const target of swap && leaving ? [...discs, leaving] : discs) {
			if (place(target, enter, dt)) isMoving = true;
		}
		renderer.render(scene, camera);
		if (isMoving && isVisible) frame = requestAnimationFrame(draw);
	}

	function handleLost(event: Event): void {
		event.preventDefault();
		onLost();
	}
	canvas.addEventListener("webglcontextlost", handleLost);
	loadNearby();

	function setCover(index: number, art: DiscArt | null): void {
		const target = discs[index];
		const current = covers[index];
		if (!target || current?.small === art?.small) return;
		covers = covers.map((cover, i) => (i === index ? art : cover));
		// The old print stays until the new one is ready.
		target.size = "none";
		target.loading = null;
		loadNearby();
		wake();
	}

	return {
		setPosition(next) {
			if (next === position) return;
			position = next;
			loadNearby();
			wake();
		},
		setSpinning(index) {
			spinning = index;
			wake();
		},
		setCover,
		swap(index, art) {
			const outgoing = discs[index];
			const isCentred = Math.abs(index - position) < 0.5;
			if (!outgoing || isStill || !isCentred || !hasArt || !isVisible) {
				setCover(index, art);
				return;
			}
			const incoming = leaving ?? makeDisc(index);
			incoming.texture?.dispose();
			incoming.texture = null;
			incoming.material.uniforms.uArt.value = null;
			incoming.material.uniforms.uReady.value = 0;
			incoming.size = "none";
			incoming.loading = null;
			incoming.spin = 0;
			// Skipping again mid-roll carries on from where the disc is.
			swap = {
				index,
				startedAt: performance.now(),
				from: outgoing.travel,
			};
			leaving = outgoing;
			discs[index] = incoming;
			// A new object, so a print still loading for the last song is dropped.
			covers = covers.map((cover, i) =>
				i === index ? art && { ...art } : cover,
			);
			loadNearby();
			wake();
		},
		setPointer(x, y) {
			if (isStill) return;
			pointer.toX = x;
			pointer.toY = y;
			wake();
		},
		setVisible(next) {
			isVisible = next;
			if (next) wake();
			else {
				cancelAnimationFrame(frame);
				frame = 0;
			}
		},
		resize(size) {
			if (size.width < 1 || size.height < 1) return;
			disc = size.disc;
			width = size.width;
			pitch = size.pitch;
			const distance = disc * CAMERA_DISTANCE;
			camera.position.z = distance;
			camera.near = distance / 20;
			camera.far = distance * 6;
			// One scene unit is one CSS pixel where the centred disc stands.
			camera.fov = (2 * Math.atan(size.height / 2 / distance) * 180) / Math.PI;
			camera.aspect = size.width / size.height;
			camera.updateProjectionMatrix();
			renderer.setSize(size.width, size.height, false);
			hasSize = true;
			// Resizing clears the canvas: draw now, not a frame later.
			cancelAnimationFrame(frame);
			frame = 0;
			if (isVisible) draw(performance.now());
		},
		dispose() {
			isDisposed = true;
			abort.abort();
			clearTimeout(restTimer);
			cancelAnimationFrame(frame);
			canvas.removeEventListener("webglcontextlost", handleLost);
			for (const target of leaving ? [...discs, leaving] : discs) {
				target.texture?.dispose();
				target.material.dispose();
				target.shadow.dispose();
				target.edge.dispose();
			}
			faceShape.dispose();
			edgeShape.dispose();
			shadowShape.dispose();
			renderer.dispose();
		},
	};
}
