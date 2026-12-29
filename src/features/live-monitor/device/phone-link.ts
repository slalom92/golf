import type { DataConnection, Peer } from "peerjs";
import type { RearTrack } from "../lib/direction";

/**
 * 두 폰을 WebRTC로 직접 연결한다. 연결을 맺을 때만 PeerJS 공개 서버를 거치고,
 * 오가는 것은 아래의 숫자와 상태뿐이다. 영상은 보내지 않는다.
 */
export type RearMessage = { type: "ready"; ready: boolean } | ({ type: "track" } & RearTrack);
export type LinkStatus = "idle" | "opening" | "waiting" | "connected" | "error";

const PREFIX = "golf-launch-monitor-";
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 헷갈리는 I, L, O, 0, 1 제외
const RETRY_MS = 2500;

export function newCode() {
  return Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => ALPHABET[n % ALPHABET.length]).join("");
}
export const cleanCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

export function parseRearMessage(raw: unknown): RearMessage | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  if (m.type === "ready" && typeof m.ready === "boolean") return { type: "ready", ready: m.ready };
  if (m.type !== "track") return null;
  const { slope, cameraRatio, points } = m;
  if (typeof slope !== "number" || typeof cameraRatio !== "number" || typeof points !== "number") return null;
  if (!(Math.abs(slope) < 10) || !(Math.abs(cameraRatio) < 2) || !Number.isFinite(points)) return null;
  return { type: "track", slope, cameraRatio, points };
}

abstract class Link {
  protected peer: Peer | null = null;
  protected connection: DataConnection | null = null;
  protected closed = false;
  status: LinkStatus = "idle";

  constructor(readonly code: string, private readonly onStatus: (status: LinkStatus) => void) {}

  protected set(status: LinkStatus) {
    if (this.closed) return;
    this.status = status;
    this.onStatus(status);
  }

  protected async open(id?: string) {
    this.set("opening");
    const { Peer } = await import("peerjs");
    if (this.closed) return null;
    const peer = id ? new Peer(id) : new Peer();
    this.peer = peer;
    // 중계 서버와 끊겨도 이미 맺은 폰끼리의 연결은 유지된다
    peer.on("disconnected", () => {
      if (!this.closed) setTimeout(() => !this.closed && !peer.destroyed && peer.disconnected && peer.reconnect(), RETRY_MS);
    });
    return peer;
  }

  close() {
    this.closed = true;
    this.peer?.destroy();
  }
}

/** 옆 폰: 코드를 만들고 뒤 폰을 기다린다 */
export class HostLink extends Link {
  constructor(onStatus: (s: LinkStatus) => void, private readonly onMessage: (m: RearMessage) => void) {
    super(newCode(), onStatus);
  }

  async start() {
    const peer = await this.open(PREFIX + this.code);
    if (!peer) return;
    peer.on("open", () => !this.connection && this.set("waiting"));
    peer.on("error", () => !this.connection && this.set("error"));
    peer.on("connection", (c) => {
      this.connection?.close(); // 뒤 폰이 새로고침하면 새 연결로 바꾼다
      this.connection = c;
      c.on("open", () => this.connection === c && this.set("connected"));
      c.on("data", (raw) => {
        const message = this.connection === c && parseRearMessage(raw);
        if (message) this.onMessage(message);
      });
      c.on("close", () => {
        if (this.connection !== c) return;
        this.connection = null;
        this.set("waiting");
      });
    });
  }
}

/** 뒤 폰: 코드로 접속하고, 끊기면 다시 시도한다 */
export class RearLink extends Link {
  private lastReady: RearMessage | null = null;

  async start() {
    const peer = await this.open();
    if (!peer) return;
    const connect = () => {
      if (this.closed || peer.destroyed) return;
      const c = peer.connect(PREFIX + this.code, { reliable: true });
      this.connection = c;
      c.on("open", () => {
        this.set("connected");
        if (this.lastReady) c.send(this.lastReady);
      });
      c.on("close", () => {
        if (this.connection !== c) return;
        this.connection = null;
        this.set("waiting");
        setTimeout(connect, RETRY_MS);
      });
    };
    peer.on("open", () => !this.connection && connect());
    peer.on("error", (e) => {
      if (this.connection?.open) return;
      this.set("error"); // 코드가 틀렸거나 옆 폰이 아직 열리지 않음
      if (e.type === "peer-unavailable") setTimeout(connect, RETRY_MS);
    });
  }

  send(message: RearMessage) {
    if (message.type === "ready") this.lastReady = message;
    if (this.connection?.open) this.connection.send(message);
  }
}
