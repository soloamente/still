import {
	AmbientLight,
	BackSide,
	BoxGeometry,
	CanvasTexture,
	Color,
	DirectionalLight,
	ExtrudeGeometry,
	Float32BufferAttribute,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshPhysicalMaterial,
	NeutralToneMapping,
	PerspectiveCamera,
	PMREMGenerator,
	Scene,
	Shape,
	SRGBColorSpace,
	type Texture,
	WebGLRenderer,
	type WebGLRenderTarget,
} from "three";

import {
	type ArtworkBack,
	type ArtworkPass,
	drawCardFace,
} from "./card-artwork";
import {
	type CardMotion,
	dragCard,
	isBackUp,
	isCardSettled,
	RESTING_CARD,
	releaseCard,
	settleCard,
	stepCard,
	turnCard,
} from "./card-motion";
import {
	CARD_ASPECT,
	CARD_HEIGHT,
	CARD_WIDTH,
	type OutlineSink,
	STAGE_BLEED,
	traceCardOutline,
} from "./card-shape";
import { CINEMA_CARD_MATERIALS, type CinemaCardLevelId } from "./levels";

const TEXTURE_WIDTH = 1536;
const MAX_PIXEL_RATIO = 2;
const CAMERA_FOV = 26;
/** Empty space round the resting card, inside the stage box. */
const CAMERA_MARGIN = 1.24;
const RADIANS_PER_PX = 0.0085;
const LEAN_YAW = 0.2;
const LEAN_PITCH = 0.14;
/** How long the old card is held still before an upgrade spins it. */
const UPGRADE_HOLD_MS = 550;
/** Radians from rest at which a spinning card can be grabbed again. */
const FRONT_ENOUGH = 0.25;
/** Release speed is measured over the last moments of the drag. */
const FLING_WINDOW_MS = 90;

export interface CardSceneOptions {
	canvas: HTMLCanvasElement;
	family: string;
	back: ArtworkBack;
	/** Skips momentum, lean and animated turns. */
	still: boolean;
	onFace: (backUp: boolean) => void;
	/** The graphics context was lost and will not draw again. */
	onLost: () => void;
}

export interface CardScene {
	show(id: CinemaCardLevelId): void;
	/** Shows `from`, spins it, and changes it into `to` while it is edge-on. */
	upgrade(from: CinemaCardLevelId, to: CinemaCardLevelId): void;
	turn(): void;
	/** Arrow keys: a nudge that springs back. */
	nudge(yaw: number, pitch: number): void;
	resize(): void;
	dispose(): void;
}

/** Artwork units (y down, origin top left) to scene units (height 1, centred). */
function sceneSink(shape: Shape): OutlineSink {
	const x = (value: number) => (value / CARD_WIDTH - 0.5) * CARD_ASPECT;
	const y = (value: number) => 0.5 - value / CARD_HEIGHT;
	return {
		moveTo: (a, b) => shape.moveTo(x(a), y(b)),
		lineTo: (a, b) => shape.lineTo(x(a), y(b)),
		bezierCurveTo: (a, b, c, d, e, f) =>
			shape.bezierCurveTo(x(a), y(b), x(c), y(d), x(e), y(f)),
	};
}

/** The card's solid: material 0 is the back, 1 the front, 2 the cut edge. */
function buildCardGeometry(id: CinemaCardLevelId): ExtrudeGeometry {
	const { thickness } = CINEMA_CARD_MATERIALS[id];
	const shape = new Shape();
	traceCardOutline(id, sceneSink(shape));
	const bevel = Math.min(0.006, thickness / 4);
	const geometry = new ExtrudeGeometry(shape, {
		depth: thickness - bevel * 2,
		bevelThickness: bevel,
		bevelSize: bevel,
		bevelOffset: -bevel,
		bevelSegments: 3,
		curveSegments: 20,
	});
	geometry.center();

	// ExtrudeGeometry writes both lids first, back then front, in equal halves.
	const lids = geometry.groups[0]?.count ?? 0;
	const total = geometry.getAttribute("position").count;
	geometry.clearGroups();
	geometry.addGroup(0, lids / 2, 0);
	geometry.addGroup(lids / 2, lids / 2, 1);
	geometry.addGroup(lids, total - lids, 2);

	const position = geometry.getAttribute("position");
	const uv = new Float32Array(total * 2);
	for (let i = 0; i < total; i++) {
		const u = position.getX(i) / CARD_ASPECT + 0.5;
		uv[i * 2] = i < lids / 2 ? 1 - u : u;
		uv[i * 2 + 1] = position.getY(i) + 0.5;
	}
	geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
	return geometry;
}

/** A dark room with three soft lamps: what foil and plastic have to reflect. */
function buildReflections(renderer: WebGLRenderer): WebGLRenderTarget {
	const room = new Scene();
	const box = new BoxGeometry();
	const walls = new MeshBasicMaterial({ color: 0x8a8c94, side: BackSide });
	const wallMesh = new Mesh(box, walls);
	wallMesh.scale.setScalar(12);
	room.add(wallMesh);
	const lamps = [
		{ at: [-3.4, 3.2, 4], size: [2.2, 4.4, 0.1], power: 7 },
		{ at: [4, 1, 3.4], size: [0.8, 6, 0.1], power: 5 },
		{ at: [0, -4.4, 3], size: [7, 0.8, 0.1], power: 2.4 },
		{ at: [1.4, 5, -3], size: [6, 0.1, 3], power: 5 },
	] as const;
	const lampMaterials = lamps.map(({ at, size, power }) => {
		const material = new MeshBasicMaterial();
		material.color.setScalar(power);
		const lamp = new Mesh(box, material);
		lamp.position.set(at[0], at[1], at[2]);
		lamp.scale.set(size[0], size[1], size[2]);
		lamp.lookAt(0, 0, 0);
		room.add(lamp);
		return material;
	});
	const generator = new PMREMGenerator(renderer);
	const target = generator.fromScene(room, 0.03);
	generator.dispose();
	box.dispose();
	walls.dispose();
	for (const material of lampMaterials) material.dispose();
	return target;
}

export function createCardScene(options: CardSceneOptions): CardScene {
	const { canvas, family, back, still, onFace, onLost } = options;
	const renderer = new WebGLRenderer({
		canvas,
		alpha: true,
		antialias: true,
		powerPreference: "high-performance",
	});
	renderer.toneMapping = NeutralToneMapping;
	const scene = new Scene();
	const reflections = buildReflections(renderer);
	scene.environment = reflections.texture;
	scene.add(new AmbientLight(0xffffff, 0.75));
	const key = new DirectionalLight(0xffffff, 1.5);
	key.position.set(-1.6, 2.2, 4);
	scene.add(key);
	const camera = new PerspectiveCamera(CAMERA_FOV, 1, 0.1, 30);
	const card = new Group();
	scene.add(card);

	const cards = new Map<
		CinemaCardLevelId,
		{ mesh: Mesh; release: () => void }
	>();
	let shown: CinemaCardLevelId | null = null;
	let motion: CardMotion = RESTING_CARD;
	let backUp = false;
	let frame = 0;
	let lastTime = 0;
	let dragging = false;
	/** Card to change into at the first edge-on moment. */
	let pending: CinemaCardLevelId | null = null;
	/** From the start of an upgrade until the new card nearly faces front. */
	let upgrading = false;
	let hold: ReturnType<typeof setTimeout> | undefined;

	function faceTexture(
		id: CinemaCardLevelId,
		pass: ArtworkPass,
		isBack: boolean,
	): CanvasTexture {
		const face = document.createElement("canvas");
		face.width = TEXTURE_WIDTH;
		face.height = Math.round(TEXTURE_WIDTH / CARD_ASPECT);
		drawCardFace(face, { id, family, pass, back: isBack ? back : undefined });
		const texture = new CanvasTexture(face);
		if (pass === "print") texture.colorSpace = SRGBColorSpace;
		texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
		return texture;
	}

	function buildCard(id: CinemaCardLevelId) {
		const look = CINEMA_CARD_MATERIALS[id];
		const geometry = buildCardGeometry(id);
		const textures: Texture[] = [];
		const face = (isBack: boolean) => {
			const print = faceTexture(id, "print", isBack);
			const surface = faceTexture(id, "surface", isBack);
			textures.push(print, surface);
			return new MeshPhysicalMaterial({
				map: print,
				metalnessMap: surface,
				roughnessMap: surface,
				metalness: 1,
				roughness: 1,
				clearcoat: look.clearcoat,
				clearcoatRoughness: 0.18,
				iridescence: look.iridescence,
				iridescenceMap: look.iridescence ? surface : null,
				iridescenceIOR: 1.9,
				iridescenceThicknessRange: [180, 520],
				envMapIntensity: id === "ticket" ? 0.45 : 1,
			});
		};
		const materials = [
			face(true),
			face(false),
			new MeshPhysicalMaterial({
				color: new Color(look.edge),
				metalness: look.edgeMetal,
				roughness: look.edgeMetal ? 0.24 : 0.6,
			}),
		];
		const mesh = new Mesh(geometry, materials);
		mesh.visible = false;
		card.add(mesh);
		return {
			mesh,
			release: () => {
				geometry.dispose();
				for (const material of materials) material.dispose();
				for (const texture of textures) texture.dispose();
			},
		};
	}

	function ensureCard(id: CinemaCardLevelId): Mesh {
		const known = cards.get(id);
		if (known) return known.mesh;
		const built = buildCard(id);
		cards.set(id, built);
		return built.mesh;
	}

	function swapTo(id: CinemaCardLevelId): void {
		ensureCard(id);
		for (const [key, entry] of cards) entry.mesh.visible = key === id;
		shown = id;
	}

	function render(): void {
		card.rotation.set(motion.pitch, motion.yaw, 0);
		renderer.render(scene, camera);
		const next = isBackUp(motion);
		if (next !== backUp) {
			backUp = next;
			onFace(next);
		}
	}

	/** Draws only while something moves. */
	function wake(): void {
		if (frame) return;
		lastTime = performance.now();
		frame = requestAnimationFrame(tick);
	}

	function tick(now: number): void {
		frame = 0;
		if (still) motion = dragging ? motion : settleCard(motion);
		else if (!dragging) {
			motion = stepCard(motion, Math.max(0, now - lastTime) / 1000);
		}
		lastTime = now;
		if (pending && Math.cos(motion.yaw) <= 0) {
			swapTo(pending);
			pending = null;
		}
		if (!pending && Math.abs(motion.yaw - motion.restYaw) < FRONT_ENOUGH) {
			upgrading = false;
		}
		render();
		if (!still && !dragging && !isCardSettled(motion)) {
			frame = requestAnimationFrame(tick);
		}
	}

	function resize(): void {
		const { clientWidth: width, clientHeight: height } = canvas;
		if (!width || !height) return;
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
		renderer.setSize(width, height, false);
		camera.aspect = width / height;
		const half = Math.tan((CAMERA_FOV * Math.PI) / 360);
		const tall = (CAMERA_MARGIN * (1 + STAGE_BLEED * 2)) / (2 * half);
		const wide = (CARD_ASPECT * CAMERA_MARGIN) / (2 * half * camera.aspect);
		camera.position.z = Math.max(tall, wide);
		camera.updateProjectionMatrix();
		wake();
	}

	let trail: { time: number; x: number; y: number }[] = [];

	function onPointerDown(event: PointerEvent): void {
		// An upgrade spin finishes on its own; grabbing it would cancel the change.
		if (event.button !== 0 || dragging || upgrading) return;
		canvas.setPointerCapture(event.pointerId);
		dragging = true;
		canvas.dataset.dragging = "";
		motion = { ...motion, leanYaw: 0, leanPitch: 0 };
		trail = [{ time: event.timeStamp, x: event.clientX, y: event.clientY }];
	}

	function onPointerMove(event: PointerEvent): void {
		const last = trail.at(-1);
		if (dragging && last) {
			motion = dragCard(
				motion,
				(event.clientX - last.x) * RADIANS_PER_PX,
				(event.clientY - last.y) * RADIANS_PER_PX,
			);
			trail = [
				...trail.filter((at) => event.timeStamp - at.time < FLING_WINDOW_MS),
				{ time: event.timeStamp, x: event.clientX, y: event.clientY },
			];
			wake();
			return;
		}
		if (still || event.pointerType !== "mouse") return;
		const box = canvas.getBoundingClientRect();
		motion = {
			...motion,
			leanYaw: ((event.clientX - box.left) / box.width - 0.5) * 2 * LEAN_YAW,
			leanPitch:
				((event.clientY - box.top) / box.height - 0.5) * 2 * LEAN_PITCH,
		};
		wake();
	}

	function onPointerEnd(event: PointerEvent): void {
		if (!dragging) return;
		dragging = false;
		delete canvas.dataset.dragging;
		const first = trail.find(
			(at) => event.timeStamp - at.time < FLING_WINDOW_MS,
		);
		const seconds = first ? (event.timeStamp - first.time) / 1000 : 0;
		const speed = (from: number, to: number) =>
			!still && seconds > 0.008 ? ((to - from) * RADIANS_PER_PX) / seconds : 0;
		motion = releaseCard(
			motion,
			first ? speed(first.x, event.clientX) : 0,
			first ? speed(first.y, event.clientY) : 0,
		);
		trail = [];
		wake();
	}

	function onPointerLeave(): void {
		if (dragging) return;
		motion = { ...motion, leanYaw: 0, leanPitch: 0 };
		wake();
	}

	function onContextLost(event: Event): void {
		event.preventDefault();
		onLost();
	}

	canvas.addEventListener("pointerdown", onPointerDown);
	canvas.addEventListener("pointermove", onPointerMove);
	canvas.addEventListener("pointerup", onPointerEnd);
	canvas.addEventListener("pointercancel", onPointerEnd);
	canvas.addEventListener("pointerleave", onPointerLeave);
	canvas.addEventListener("webglcontextlost", onContextLost);
	resize();

	return {
		show(id) {
			clearTimeout(hold);
			pending = null;
			upgrading = false;
			const isFirst = shown === null;
			swapTo(id);
			// Arrives already turning; picking another card gives it a small swing.
			motion = still
				? RESTING_CARD
				: {
						...RESTING_CARD,
						yaw: isFirst ? -1.15 : -0.5,
						pitch: isFirst ? 0.25 : 0,
					};
			// Uploads the new card before it moves, so the swing itself stays smooth.
			render();
			wake();
		},
		upgrade(from, to) {
			if (still) {
				swapTo(to);
				motion = RESTING_CARD;
				wake();
				return;
			}
			swapTo(from);
			// Compiled now, so the change itself drops no frame.
			const next = ensureCard(to);
			next.visible = true;
			renderer.compile(scene, camera);
			for (const material of next.material as MeshPhysicalMaterial[]) {
				if (material.map) renderer.initTexture(material.map);
				if (material.roughnessMap) renderer.initTexture(material.roughnessMap);
			}
			next.visible = false;
			pending = to;
			upgrading = true;
			motion = RESTING_CARD;
			render();
			hold = setTimeout(() => {
				motion = turnCard(motion, 4);
				wake();
			}, UPGRADE_HOLD_MS);
		},
		turn() {
			motion = turnCard({ ...motion, leanYaw: 0, leanPitch: 0 });
			wake();
		},
		nudge(yaw, pitch) {
			motion = still
				? motion
				: {
						...motion,
						yawVelocity: motion.yawVelocity + yaw,
						pitchVelocity: motion.pitchVelocity + pitch,
					};
			wake();
		},
		resize,
		dispose() {
			clearTimeout(hold);
			cancelAnimationFrame(frame);
			frame = 0;
			canvas.removeEventListener("pointerdown", onPointerDown);
			canvas.removeEventListener("pointermove", onPointerMove);
			canvas.removeEventListener("pointerup", onPointerEnd);
			canvas.removeEventListener("pointercancel", onPointerEnd);
			canvas.removeEventListener("pointerleave", onPointerLeave);
			canvas.removeEventListener("webglcontextlost", onContextLost);
			for (const entry of cards.values()) entry.release();
			reflections.dispose();
			renderer.dispose();
		},
	};
}
