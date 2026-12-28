const CAMERA = { width: 1280, height: 720 };
const OPEN = {
  mic: () => navigator.mediaDevices.getUserMedia({ audio: true }),
  camera: () => navigator.mediaDevices.getUserMedia({ video: CAMERA }),
  screen: () => navigator.mediaDevices.getDisplayMedia(),
};
const TRY_MS = 20_000; // enough for a slow network

/**
 * The video call of a session. Picture and sound go from browser to browser,
 * the live connection only carries the "call" messages that bring the two together.
 * The host always calls and the guest asks for a call, so they never call each other at the same time.
 */
export class PeerCall {
  mine = { mic: null, camera: null, screen: null }; // the open tracks
  theirs = null; // { sound, picture, mic, camera, screen }: their two tracks, and what they have turned on
  hasFailed = false; // the last try did not work, and this one is still going on

  #live;
  #isHost;
  #onChange;
  #iceServers;
  #peer; // the connection of the current try, and its id
  #id;
  #channel;
  #timer;
  #isAlone;
  #closing = new AbortController();

  /** Create it before the live connection opens, or it misses the "welcome". */
  constructor(live, isHost, onChange) {
    this.#live = live;
    this.#isHost = isHost;
    this.#onChange = onChange;

    const on = (type, listener) => live.addEventListener(type, listener, { signal: this.#closing.signal });
    on("welcome", ({ data }) => {
      this.#iceServers = data.iceServers;
      if (!this.isConnected) this.#start();
    });
    on("people", ({ data }) => {
      this.#isAlone = data.people.length < 2;
      this.hasFailed = false; // somebody came or left, so this is a new chance
    });
    on("call", ({ data }) => this.#receive(data).catch((error) => console.error("Video call:", error)));
  }

  get isConnected() {
    return this.#peer?.connectionState === "connected";
  }

  get #isClosed() {
    return this.#closing.signal.aborted;
  }

  isOn(kind) {
    return Boolean(this.mine[kind]?.enabled);
  }

  /** Turns on microphone and camera. Returns the ones that do not work. */
  async openDevices() {
    try {
      this.#keep(await navigator.mediaDevices.getUserMedia({ audio: true, video: CAMERA }), "camera");
    } catch {
      if (this.#isClosed) return [];
      // maybe only one of them is missing or blocked
      await Promise.allSettled([this.toggle("mic"), this.toggle("camera")]);
    }
    return this.#isClosed ? [] : ["mic", "camera"].filter((kind) => !this.mine[kind]);
  }

  /** Turns "mic", "camera" or "screen" on or off. Fails when the browser or the person says no. */
  async toggle(kind) {
    const track = this.mine[kind];
    if (!track) return this.#keep(await OPEN[kind](), kind);

    // the microphone stays open, so talking again works at once. The light of the camera has to go out
    if (kind === "mic") track.enabled = !track.enabled;
    else this.#drop(kind);
    this.#publish();
  }

  close() {
    this.#closing.abort();
    clearTimeout(this.#timer);
    this.#peer?.close();
    Object.keys(this.mine).forEach((kind) => this.#drop(kind));
  }

  #keep(stream, videoKind) {
    // the person left while the browser was still asking
    if (this.#isClosed) return stream.getTracks().forEach((track) => track.stop());

    for (const track of stream.getTracks()) {
      const kind = track.kind === "audio" ? "mic" : videoKind;
      this.#drop(kind);
      this.mine[kind] = track;
      // unplugged, or stopped with the browser's own button
      track.onended = () => {
        this.#drop(kind);
        this.#publish();
      };
    }
    this.#publish();
  }

  #drop(kind) {
    if (this.mine[kind]) this.mine[kind].onended = null;
    this.mine[kind]?.stop();
    this.mine[kind] = null;
  }

  // sends what is turned on now. There is one picture per person, so the screen replaces the camera
  #publish() {
    const { mic, camera, screen } = this.mine;
    const [audio, video] = this.#peer?.getTransceivers() ?? [];
    audio?.sender.replaceTrack(mic).catch(console.error);
    video?.sender.replaceTrack(screen ?? camera).catch(console.error);
    if (this.#channel?.readyState === "open") {
      const isOn = Object.fromEntries(Object.keys(this.mine).map((kind) => [kind, this.isOn(kind)]));
      this.#channel.send(JSON.stringify(isOn));
    }
    this.#onChange();
  }

  #send(message) {
    this.#live.send({ type: "call", ...message });
  }

  #start() {
    if (this.#isHost) this.#call().catch((error) => console.error("Video call:", error));
    else this.#send({ wanted: true });
  }

  async #call() {
    const peer = this.#newPeer(Math.random());
    peer.addTransceiver("audio");
    peer.addTransceiver("video");
    await this.#describe(peer);
  }

  async #receive({ wanted, id, description, candidate, hasFailed }) {
    if (wanted) return this.#isHost && this.#call();
    if (description?.type === "offer") {
      this.hasFailed = Boolean(hasFailed);
      return this.#answer(id, description);
    }
    if (id !== this.#id) return; // from an older try
    if (description) await this.#peer.setRemoteDescription(description);
    else await this.#peer.addIceCandidate(candidate);
  }

  async #answer(id, offer) {
    const peer = this.#newPeer(id);
    await peer.setRemoteDescription(offer);
    for (const transceiver of peer.getTransceivers()) transceiver.direction = "sendrecv";
    await this.#describe(peer);
  }

  // when a newer try closes this peer, the browser never gets past the await
  async #describe(peer) {
    const id = this.#id;
    this.#publish();
    await peer.setLocalDescription();
    // the description contains the addresses that are known by now, each later one follows on its own
    peer.onicecandidate = ({ candidate }) => candidate?.candidate && this.#send({ id, candidate });
    this.#send({ id, description: peer.localDescription, hasFailed: this.hasFailed });
  }

  // A browser reports a failure late, and never when it finds no way at all. So the host gives every try a fixed time.
  #watch() {
    clearTimeout(this.#timer);
    if (this.isConnected) this.hasFailed = false;
    else if (this.#isHost)
      this.#timer = setTimeout(() => {
        if (this.#isAlone) return;
        this.hasFailed = true;
        this.#start();
      }, TRY_MS);
  }

  #newPeer(id) {
    this.#peer?.close();
    this.theirs = null;

    const peer = new RTCPeerConnection({ iceServers: this.#iceServers });
    peer.onconnectionstatechange = () => {
      if (peer.connectionState !== "failed") this.#watch(); // by then the clock is running already
      this.#onChange();
    };

    // tells the other page what is turned on: a camera that is off looks like a frozen picture
    const channel = peer.createDataChannel("media", { negotiated: true, id: 0 });
    channel.onopen = () => !this.#isClosed && this.#publish(); // it can open while the person leaves
    channel.onmessage = ({ data }) => {
      const { mic, camera, screen } = JSON.parse(data) ?? {};
      const [sound, picture] = peer.getReceivers().map(({ track }) => track);
      this.theirs = { sound, picture, mic, camera, screen };
      this.#onChange();
    };

    this.#id = id;
    this.#channel = channel;
    this.#peer = peer;
    this.#watch();
    return peer;
  }
}
