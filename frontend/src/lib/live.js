import * as Y from "yjs";
import axiosInstance from "./axios";

// backend/src/lib/live.js knows these numbers too
export const ENDED = 4001;
export const REPLACED = 4002;

const MAX_WAIT_MS = 8_000;
const SILENCE_MS = 50_000; // the server says something every 20 seconds

/**
 * The live connection of one session. It comes back by itself after a break.
 * `shared` is a Yjs document: the same on both sides, also after a break or a restart of the server.
 * Everything else arrives as an event of its type: live.addEventListener("cursor", ({ data }) => ...)
 */
export class LiveSession extends EventTarget {
  shared = new Y.Doc();
  isOpen = false; // from "welcome" until the connection breaks

  #url;
  #socket;
  #timer;
  #failures = 0;

  constructor(sessionId) {
    super();
    this.#url = new URL(`${axiosInstance.defaults.baseURL}/sessions/${sessionId}/live`, window.location.href);
    this.#url.protocol = this.#url.protocol.replace("http", "ws");

    this.shared.on("update", (change, origin) => {
      if (origin !== this && this.isOpen) this.#socket.send(change);
    });
  }

  connect = () => {
    this.close();
    this.#socket = new WebSocket(this.#url);
    this.#socket.binaryType = "arraybuffer";
    this.#watch();

    this.#socket.onmessage = ({ data }) => {
      this.#watch();
      if (typeof data !== "string") return Y.applyUpdate(this.shared, new Uint8Array(data), this);

      const message = JSON.parse(data);
      if (message.type === "ping") return this.send({ type: "pong" });
      if (message.type === "welcome") {
        this.isOpen = true;
        this.#failures = 0;
        // what I did during a break, and all that a restarted server has lost
        this.#socket.send(Y.encodeStateAsUpdate(this.shared));
      }
      this.#tell(message.type, message);
    };
    this.#socket.onclose = ({ code }) => {
      if (code !== ENDED && code !== REPLACED) return this.#retry();
      this.close();
      this.#tell("closed", code);
    };
  };

  /** False when there is no connection. "welcome" is the moment to send again. */
  send(message) {
    if (this.isOpen) this.#socket.send(JSON.stringify(message));
    return this.isOpen;
  }

  close() {
    this.isOpen = false;
    clearTimeout(this.#timer);
    if (!this.#socket) return;
    this.#socket.onmessage = this.#socket.onclose = null;
    this.#socket.close();
    this.#socket = null;
  }

  #tell(type, data) {
    this.dispatchEvent(new MessageEvent(type, { data }));
  }

  // a dead connection can look open for minutes
  #watch() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#retry(), SILENCE_MS);
  }

  #retry() {
    this.close();
    this.#failures += 1;
    if (this.#failures === 2) this.#tell("lost"); // the first try often works, so stay quiet
    this.#timer = setTimeout(this.connect, Math.min(250 * 2 ** this.#failures, MAX_WAIT_MS));
  }
}
