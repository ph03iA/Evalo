// Two pages call each other. Only the parts that belong to the browser are replaced.
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { setImmediate } from "node:timers";
import { PeerCall } from "../src/lib/peerCall.js";

const track = (kind) => ({ kind, enabled: true, readyState: "live", stop() { this.readyState = "ended"; } });
const streamOf = (...kinds) => ({ all: kinds.map(track), getTracks() { return this.all; } });

let calls;
let peers; // every connection that a page has opened
let pathIsOpen;

// Connects when an answer arrives. As strict as a browser: no candidate before the description, nothing after close().
class FakePeer {
  connectionState = "new";
  transceivers = [];

  constructor() {
    this.number = peers.push(this) - 1;
  }
  createDataChannel() {
    this.channel = { readyState: "connecting", send: (data) => queueMicrotask(() => this.partner.channel.onmessage({ data })) };
    return this.channel;
  }
  addTransceiver(kind) {
    const replaceTrack = async (next) => {
      if (this.connectionState === "closed") throw new Error("used after close()");
      sender.track = next;
    };
    const sender = { track: null, replaceTrack };
    this.transceivers.push({ sender, receiver: { track: track(kind) } });
  }
  getTransceivers() {
    return this.transceivers;
  }
  getReceivers() {
    return this.transceivers.map(({ receiver }) => receiver);
  }
  async setLocalDescription() {
    this.localDescription = { type: this.partner ? "answer" : "offer", number: this.number };
    setImmediate(() => this.onicecandidate?.({ candidate: { candidate: "an address" } }));
  }
  async setRemoteDescription({ type, number }) {
    if (this.connectionState === "closed") throw new Error("used after close()");
    this.partner = peers[number];
    if (type === "offer") return ["audio", "video"].forEach((kind) => this.addTransceiver(kind));
    if (pathIsOpen) for (const peer of [this, this.partner]) peer.change("connected");
    if (pathIsOpen) for (const { channel } of [this, this.partner]) channel.onopen();
  }
  async addIceCandidate() {
    if (!this.partner) throw new Error("a candidate came before the description");
  }
  change(state) {
    this.connectionState = state;
    if (state === "connected") this.channel.readyState = "open";
    this.onconnectionstatechange();
  }
  close() {
    this.connectionState = "closed";
  }
}

// The live connection of a session: says welcome, tells who is here, and passes "call" messages on.
const newRoom = () => {
  const here = new Map();
  const say = (live, type, data) => live.dispatchEvent(new MessageEvent(type, { data }));
  const tellWhoIsHere = () => here.forEach((live) => say(live, "people", { people: [...here.keys()] }));

  return {
    // a new page, or one that comes back after a break
    enter(name, live = new EventTarget()) {
      if (!live.call) calls.push((live.call = new PeerCall(live, name === "host", () => {})));
      live.send = (message) => {
        const other = [...here].find(([id]) => id !== name)?.[1];
        if (other) setImmediate(() => say(other, message.type, JSON.parse(JSON.stringify(message))));
      };
      here.set(name, live);
      say(live, "welcome", { iceServers: [] });
      tellWhoIsHere();
      return live;
    },
    leave(name) {
      here.delete(name);
      tellWhoIsHere();
    },
  };
};
const manyMessages = async () => {
  for (let round = 0; round < 12; round += 1) await new Promise((resolve) => setImmediate(resolve));
};
const inOneCall = (...pages) =>
  pages.every(({ call }) => call.isConnected) && peers.filter((peer) => peer.connectionState === "connected").length === 2;

beforeEach(() => {
  calls = [];
  peers = [];
  pathIsOpen = true;
  globalThis.RTCPeerConnection = FakePeer;
  mock.method(console, "error", (...problem) => assert.fail(problem.join(" ")));
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async ({ audio, video }) => streamOf(...(audio ? ["audio"] : []), ...(video ? ["video"] : [])) },
  });
});
afterEach(() => {
  calls.forEach((call) => call.close());
  mock.restoreAll();
  mock.timers.reset();
});

for (const [first, second] of [["host", "guest"], ["guest", "host"]]) {
  test(`the call starts when the ${first} was there first, and again after a refresh`, async () => {
    const room = newRoom();
    const pages = {};
    for (const name of [first, second, first, second]) {
      pages[name]?.call.close();
      pages[name] = room.enter(name);
      await manyMessages();
      if (pages[second]) assert.ok(inOneCall(pages.host, pages.guest), `after the ${name} came`);
    }
  });
}

test("a call that works goes on when the live connection was gone for a moment", async () => {
  const room = newRoom();
  const [host, guest] = [room.enter("host"), room.enter("guest")];
  await manyMessages();
  const before = peers.length;

  for (const [name, live] of [["guest", guest], ["host", host]]) {
    room.leave(name);
    room.enter(name, live);
  }
  await manyMessages();
  assert.equal(peers.length, before);
});

test("several tries at the same time end in one call", async () => {
  const room = newRoom();
  const [host, guest] = [room.enter("host"), room.enter("guest")];
  // nobody is connected yet, so every welcome starts a new try while messages of the last one are on the way
  for (let restart = 0; restart < 3; restart += 1) {
    room.enter("host", host);
    room.enter("guest", guest);
  }
  await manyMessages();
  assert.ok(inOneCall(host, guest));
});

test("the host tries again every 20 seconds and both pages know it, but nobody calls an empty room", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  pathIsOpen = false;
  const room = newRoom();
  const host = room.enter("host");
  await manyMessages();
  mock.timers.tick(20_000);
  assert.equal(peers.length, 1);

  const guest = room.enter("guest");
  await manyMessages();
  assert.deepEqual([host.call.hasFailed, guest.call.hasFailed], [false, false]);
  mock.timers.tick(20_000);
  await manyMessages();
  assert.deepEqual([host.call.hasFailed, guest.call.hasFailed], [true, true]);

  pathIsOpen = true;
  mock.timers.tick(20_000);
  assert.equal(host.call.hasFailed, true);
  await manyMessages();
  assert.ok(inOneCall(host, guest));
  assert.deepEqual([host.call.hasFailed, guest.call.hasFailed], [false, false]);
});

test("the note about a failed try goes away when the other person leaves", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  pathIsOpen = false;
  const room = newRoom();
  const [host] = [room.enter("host"), room.enter("guest")];
  await manyMessages();
  mock.timers.tick(20_000);
  assert.equal(host.call.hasFailed, true);
  room.leave("guest");
  assert.equal(host.call.hasFailed, false);
});

test("the other page gets my picture and sound, and learns what I turn off", async () => {
  const room = newRoom();
  const [host, guest] = [room.enter("host"), room.enter("guest")];
  await manyMessages();
  await guest.call.openDevices(); // after the call has started
  await manyMessages();
  const sent = () => peers.at(-1).transceivers.map(({ sender }) => sender.track);
  const { mic, camera } = guest.call.mine;
  assert.deepEqual(sent(), [mic, camera]);
  assert.equal(host.call.theirs.camera, true);

  await guest.call.toggle("camera");
  await guest.call.toggle("mic");
  await manyMessages();
  assert.deepEqual(sent(), [mic, null]);
  assert.deepEqual([camera.readyState, mic.readyState, mic.enabled], ["ended", "live", false]);
  assert.deepEqual([host.call.theirs.mic, host.call.theirs.camera], [false, false]);
});

test("a missing camera does not cost the microphone", async () => {
  const { getUserMedia } = navigator.mediaDevices;
  navigator.mediaDevices.getUserMedia = async (want) => {
    if (want.video) throw new Error("no camera");
    return getUserMedia(want);
  };
  const { call } = newRoom().enter("host");

  assert.deepEqual(await call.openDevices(), ["camera"]);
  assert.equal(call.isOn("mic"), true);
});

test("leaving in the moment the call starts is no error", async () => {
  const { call } = newRoom().enter("host");
  await manyMessages();
  call.close();
  peers[0].channel.onopen();
  await manyMessages();
});

test("who leaves while the browser asks for the camera is not filmed", async () => {
  const stream = streamOf("audio", "video");
  let allow;
  navigator.mediaDevices.getUserMedia = () => new Promise((resolve) => (allow = resolve));
  const { call } = newRoom().enter("host");
  const opening = call.openDevices();
  call.close();
  allow(stream);

  assert.deepEqual(await opening, []);
  assert.deepEqual(stream.all.map(({ readyState }) => readyState), ["ended", "ended"]);
});
