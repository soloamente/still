import type { CompanionActivityMessage } from "../presence/activity-log";
import { readSenseDiscordClientId } from "./application-id";
import { DiscordPresenceWriter } from "./presence-writer";

/** Discord desktop listens here. The first open port is the running client. */
export const DISCORD_DESKTOP_PORTS = [
	6463, 6464, 6465, 6466, 6467, 6468, 6469, 6470, 6471, 6472,
] as const;

/**
 * Discord's local RPC websocket. Unlike the named pipe there is no handshake
 * frame: the client id goes in the URL, and every message is JSON text.
 * Without `client_id` Discord closes at once with 4000 "No Client ID Specified".
 */
export function discordDesktopSocketUrl(
	port: number,
	clientId: string,
): string {
	return `ws://127.0.0.1:${port}/?v=1&client_id=${encodeURIComponent(clientId)}&encoding=json`;
}

type DiscordSocket = {
	onopen: ((event: Event) => void) | null;
	onmessage: ((event: MessageEvent) => void) | null;
	onclose: ((event: CloseEvent) => void) | null;
	onerror: ((event: Event) => void) | null;
	send(data: string): void;
	close(): void;
};

type DiscordSocketFactory = (url: string) => DiscordSocket;

export type DiscordDesktopConnectionStatus =
	| "connected"
	| "closed"
	| "refused"
	| "missing";

/** Why Discord closed the socket before READY. Codes are Discord RPC close codes. */
export type DiscordDesktopRefusal = {
	code: number | null;
	reason: string;
};

type ReadyResult =
	| { ready: true }
	| { ready: false; refusal: DiscordDesktopRefusal };

const OPEN_TIMEOUT_MS = 400;
/** Discord checks the origin against the app's RPC origins over the network. It took up to ~15s in testing. */
const READY_TIMEOUT_MS = 20_000;
/** After a refusal, playback ticks wait this long before asking Discord again. */
const REFUSAL_RETRY_MS = 5 * 60_000;

/**
 * One Discord desktop session over the local websocket, created only after
 * Discord sent READY. The writer skips repeat writes.
 */
export class DiscordDesktopSession {
	private readonly writer: DiscordPresenceWriter;
	private opened = true;

	constructor(
		private readonly socket: DiscordSocket,
		pid: number,
	) {
		this.writer = new DiscordPresenceWriter(pid);
		this.socket.onmessage = (event) => {
			logDiscordError(event.data);
		};
	}

	get isOpen(): boolean {
		return this.opened;
	}

	markClosed(): void {
		this.opened = false;
	}

	publish(
		message: Parameters<DiscordPresenceWriter["next"]>[0],
		now: number,
	): void {
		const command = this.writer.next(message, now);
		if (!command || !this.opened) return;
		this.socket.send(JSON.stringify(command));
	}
}

/** First Discord desktop port that accepts a socket, or null when Discord is closed. */
export function openDiscordDesktopSocket(input: {
	clientId: string;
	ports?: readonly number[];
	timeoutMs?: number;
	createSocket?: DiscordSocketFactory;
}): Promise<DiscordSocket | null> {
	const ports = input.ports ?? DISCORD_DESKTOP_PORTS;
	const timeoutMs = input.timeoutMs ?? OPEN_TIMEOUT_MS;
	const createSocket =
		input.createSocket ??
		((url) => new WebSocket(url) as unknown as DiscordSocket);
	return new Promise((resolve) => {
		let index = 0;
		const tryNext = () => {
			const port = ports[index];
			if (port == null) {
				resolve(null);
				return;
			}
			index += 1;
			let settled = false;
			const socket = createSocket(
				discordDesktopSocketUrl(port, input.clientId),
			);
			const timer = setTimeout(() => {
				finish(false);
			}, timeoutMs);
			const finish = (opened: boolean) => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				if (opened) {
					socket.onerror = null;
					resolve(socket);
					return;
				}
				try {
					socket.close();
				} catch {
					// A refused port has nothing to close.
				}
				tryNext();
			};
			socket.onopen = () => {
				finish(true);
			};
			socket.onerror = () => {
				finish(false);
			};
		};
		tryNext();
	});
}

/**
 * An open socket is not acceptance: Discord checks the client id and the
 * page origin first, then sends READY or closes (4000 no client id,
 * 4001 invalid origin, 4002 rate limited).
 */
export function waitForDiscordReady(
	socket: DiscordSocket,
	timeoutMs: number = READY_TIMEOUT_MS,
): Promise<ReadyResult> {
	return new Promise((resolve) => {
		let settled = false;
		const settle = (result: ReadyResult) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			socket.onmessage = null;
			socket.onclose = null;
			resolve(result);
		};
		const timer = setTimeout(() => {
			settle({
				ready: false,
				refusal: { code: null, reason: "Discord did not answer" },
			});
			try {
				socket.close();
			} catch {
				// Already closing.
			}
		}, timeoutMs);
		socket.onmessage = (event) => {
			const message = parseDiscordMessage(event.data);
			if (message?.cmd === "DISPATCH" && message.evt === "READY") {
				settle({ ready: true });
			}
		};
		socket.onclose = (event) => {
			settle({
				ready: false,
				refusal: { code: event.code ?? null, reason: event.reason ?? "" },
			});
		};
	});
}

let session: DiscordDesktopSession | null = null;
let opening: Promise<DiscordDesktopConnectionStatus> | null = null;
let refusedUntil: number | null = null;
let lastRefusal: DiscordDesktopRefusal | null = null;

/**
 * Connect once and reuse the session. After a refusal, playback ticks skip
 * Discord for a while; `force` (the popup's Check again) always asks again.
 */
export async function ensureDiscordDesktop(input?: {
	clientId?: string | null;
	createSocket?: DiscordSocketFactory;
	ports?: readonly number[];
	force?: boolean;
}): Promise<DiscordDesktopConnectionStatus> {
	if (session?.isOpen) return "connected";
	if (opening) return opening;
	const clientId =
		input?.clientId === undefined ? readSenseDiscordClientId() : input.clientId;
	if (!clientId) return "missing";
	if (!input?.force && refusedUntil != null && Date.now() < refusedUntil) {
		return "refused";
	}
	opening = connectDiscordDesktop(clientId, input).finally(() => {
		opening = null;
	});
	return opening;
}

async function connectDiscordDesktop(
	clientId: string,
	input?: { createSocket?: DiscordSocketFactory; ports?: readonly number[] },
): Promise<DiscordDesktopConnectionStatus> {
	const socket = await openDiscordDesktopSocket({
		clientId,
		ports: input?.ports,
		createSocket: input?.createSocket,
	});
	if (!socket) {
		session = null;
		return "closed";
	}
	const result = await waitForDiscordReady(socket);
	if (!result.ready) {
		session = null;
		refusedUntil = Date.now() + REFUSAL_RETRY_MS;
		lastRefusal = result.refusal;
		console.info(
			"Sense Companion: Discord refused the local connection",
			result.refusal,
		);
		return "refused";
	}
	refusedUntil = null;
	lastRefusal = null;
	const created = new DiscordDesktopSession(socket, 1);
	socket.onclose = () => {
		created.markClosed();
		if (session === created) session = null;
	};
	session = created;
	return "connected";
}

/** Push one playback message to Discord desktop. False when Discord is closed or refused. */
export async function publishDiscordDesktopActivity(
	message: CompanionActivityMessage & {
		profileButtonUrl?: string | null;
		titleButtonUrl?: string | null;
	},
	input?: {
		now?: number;
		clientId?: string | null;
		createSocket?: DiscordSocketFactory;
		ports?: readonly number[];
	},
): Promise<boolean> {
	const status = await ensureDiscordDesktop(input);
	const active = session;
	if (status !== "connected" || !active) return false;
	active.publish(message, input?.now ?? Date.now());
	return true;
}

/** Popup status. Connected means Discord desktop sent READY for this client. */
export async function requestDiscordDesktopStatus(input?: {
	clientId?: string | null;
	createSocket?: DiscordSocketFactory;
	ports?: readonly number[];
}): Promise<DiscordDesktopConnectionStatus> {
	return ensureDiscordDesktop({ ...input, force: true });
}

/** Last refusal from Discord, for diagnostics. Null after a good connection. */
export function lastDiscordDesktopRefusal(): DiscordDesktopRefusal | null {
	return lastRefusal;
}

/** Test hook. The next publish opens a fresh socket. */
export function resetDiscordDesktopSession(): void {
	session = null;
	opening = null;
	refusedUntil = null;
	lastRefusal = null;
}

type DiscordRpcMessage = {
	cmd?: unknown;
	evt?: unknown;
	nonce?: unknown;
	data?: unknown;
};

function parseDiscordMessage(data: unknown): DiscordRpcMessage | null {
	if (typeof data !== "string") return null;
	try {
		const parsed: unknown = JSON.parse(data);
		return parsed && typeof parsed === "object"
			? (parsed as DiscordRpcMessage)
			: null;
	} catch {
		return null;
	}
}

/** Discord answers each command; an ERROR reply means the activity was not set. */
function logDiscordError(data: unknown): void {
	const message = parseDiscordMessage(data);
	if (message?.evt === "ERROR") {
		console.info("Sense Companion: Discord rejected a command", message.data);
	}
}
