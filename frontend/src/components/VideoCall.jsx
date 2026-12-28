import {
  MaximizeIcon,
  MicIcon,
  MicOffIcon,
  MonitorUpIcon,
  MonitorXIcon,
  PhoneOffIcon,
  VideoIcon,
  VideoOffIcon,
  Volume2Icon,
} from "lucide-react";
import { memo, useEffect, useReducer, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router";
import { PeerCall } from "../lib/peerCall";

const CONTROLS = [
  { kind: "mic", name: "microphone", OnIcon: MicIcon, OffIcon: MicOffIcon },
  { kind: "camera", name: "camera", OnIcon: VideoIcon, OffIcon: VideoOffIcon },
  { kind: "screen", name: "screen sharing", OnIcon: MonitorXIcon, OffIcon: MonitorUpIcon },
];
const nameOf = (kind) => CONTROLS.find((control) => control.kind === kind).name;
const canShareScreen = Boolean(navigator.mediaDevices?.getDisplayMedia); // phones cannot

const warnNoAccess = (kinds) =>
  toast.error(`No access to your ${kinds.map(nameOf).join(" and ")}. Please allow it in your browser.`, { id: "no-access" });

function Picture({ track, ...props }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.srcObject = track ? new MediaStream([track]) : null;
  }, [track]);

  return <video ref={ref} autoPlay playsInline muted {...props} />;
}

// Apart from the picture: a video element stays silent until its first picture arrives, and some people have no camera.
function Sound({ track, name }) {
  const ref = useRef(null);
  const [isBlocked, setIsBlocked] = useState(false);

  const play = () =>
    ref.current.play().then(
      () => setIsBlocked(false),
      (error) => setIsBlocked(error.name === "NotAllowedError")
    );

  useEffect(() => {
    ref.current.srcObject = new MediaStream([track]);
  }, [track]);

  // browsers refuse to play sound before the first click or an open microphone, so try again after every change
  useEffect(() => {
    if (ref.current.paused) play();
  });

  return (
    <>
      <audio ref={ref} />
      {isBlocked && (
        <button
          onClick={play}
          className="absolute inset-0 m-auto w-fit h-fit flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-black font-semibold cursor-pointer"
        >
          <Volume2Icon className="w-4 h-4" />
          Click to hear {name}
        </button>
      )}
    </>
  );
}

/** `name` is the other person, undefined while nobody else is here. */
function VideoCall({ live, isHost, name }) {
  const navigate = useNavigate();
  const [call, setCall] = useState(null);
  const [, redraw] = useReducer((count) => count + 1, 0);

  // runs before the page opens the live connection, because the effects of a child come first
  useEffect(() => {
    const newCall = new PeerCall(live, isHost, redraw);
    setCall(newCall);
    newCall.openDevices().then((missing) => missing.length && warnNoAccess(missing));
    return () => newCall.close();
  }, [live, isHost]);

  if (!call) return null;

  const { mine, theirs } = call;
  const myPicture = mine.screen ?? mine.camera;
  const toggle = (kind) =>
    call.toggle(kind).catch((error) => {
      console.error(`Could not turn on the ${nameOf(kind)}:`, error);
      if (kind !== "screen") warnNoAccess([kind]); // saying no to the screen question is normal
    });

  let notice = null;
  if (!name) notice = "Waiting for the other person to join";
  else if (!call.isConnected && call.hasFailed)
    notice = `No video connection to ${name}. One of your networks may block it. Trying again...`;
  else if (!call.isConnected || !theirs) notice = `Connecting to ${name}...`;
  else if (!theirs.camera && !theirs.screen) notice = `${name} has turned the camera off`;

  return (
    <div className="h-full flex flex-col gap-3">
      <div className="flex-1 min-h-0 relative bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800">
        <Picture track={theirs?.picture} aria-label={name} className="w-full h-full object-contain" />

        {notice ? (
          <p role="status" className="absolute inset-0 flex items-center justify-center p-6 bg-zinc-950 text-center text-zinc-400">
            {notice}
          </p>
        ) : (
          <button
            onClick={({ currentTarget }) =>
              document.fullscreenElement ? document.exitFullscreen() : currentTarget.parentElement.requestFullscreen()
            }
            className="absolute top-3 right-3 p-2 rounded-lg bg-zinc-900/80 text-zinc-300 hover:text-white transition-colors cursor-pointer"
            title="Full screen"
          >
            <MaximizeIcon className="w-4 h-4" />
          </button>
        )}

        {theirs && <Sound track={theirs.sound} name={name} />}

        {name && call.isConnected && theirs && (
          <span className="absolute bottom-3 left-3 flex items-center gap-1.5 px-2 py-1 rounded-lg bg-zinc-900/80 text-sm text-zinc-200">
            {!theirs.mic && <MicOffIcon className="w-4 h-4 text-red-400" aria-label="Microphone is off" />}
            {name}
          </span>
        )}

        {/* it would cover a corner of their screen */}
        {myPicture && !theirs?.screen && (
          <Picture
            track={myPicture}
            aria-label="Your picture"
            className={`absolute bottom-3 right-3 w-1/4 max-w-48 rounded-lg border border-zinc-700 ${mine.screen ? "" : "-scale-x-100"}`}
          />
        )}
      </div>

      <div className="flex justify-center gap-3 bg-zinc-900/80 p-3 rounded-xl border border-zinc-800">
        {CONTROLS.filter(({ kind }) => kind !== "screen" || canShareScreen).map(({ kind, name, OnIcon, OffIcon }) => {
          const isOn = call.isOn(kind);
          const Icon = isOn ? OnIcon : OffIcon;
          return (
            <button
              key={kind}
              onClick={() => toggle(kind)}
              className={`p-3 rounded-lg transition-colors cursor-pointer ${
                isOn ? "bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30" : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
              }`}
              title={`Turn ${isOn ? "off" : "on"} ${name}`}
            >
              <Icon className="w-5 h-5" />
            </button>
          );
        })}
        <button
          onClick={() => navigate("/dashboard")}
          className="p-3 rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors cursor-pointer"
          title="Leave the session"
        >
          <PhoneOffIcon className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

export default memo(VideoCall);
