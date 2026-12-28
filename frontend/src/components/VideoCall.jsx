import {
  LinkIcon,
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
const canFillScreen = document.fullscreenEnabled; // iPhones cannot

const warnNoAccess = (kinds) =>
  toast.error(`No access to your ${kinds.map(nameOf).join(" and ")}. Please allow it in your browser.`, { id: "no-access" });

const copyInviteLink = async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    toast.success("Invite link copied!");
  } catch {
    toast.error("Could not copy. Please copy the address of this page instead.");
  }
};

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
        <button onClick={play} className="btn absolute inset-0 m-auto w-fit btn-primary">
          <Volume2Icon className="size-4" />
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
    <section aria-label="Call" className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
        <Picture track={theirs?.picture} aria-label={name} className="size-full object-contain" />

        {notice && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-base-200 p-6 text-center">
            <p role="status">{notice}</p>
            {!name && isHost && (
              <button onClick={copyInviteLink} className="btn btn-primary">
                <LinkIcon className="size-4" />
                Copy invite link
              </button>
            )}
          </div>
        )}
        {!notice && canFillScreen && (
          <button
            onClick={({ currentTarget }) =>
              document.fullscreenElement ? document.exitFullscreen() : currentTarget.parentElement.requestFullscreen()
            }
            className="btn absolute top-2 right-2 btn-square btn-sm"
            title="Full screen"
          >
            <MaximizeIcon className="size-4" />
          </button>
        )}

        {theirs && <Sound track={theirs.sound} name={name} />}

        {name && call.isConnected && theirs && (
          <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-selector bg-secondary px-1.5 py-0.5 text-sm font-semibold text-secondary-content">
            {!theirs.mic && <MicOffIcon className="size-4" aria-label="Microphone is off" />}
            {name}
          </span>
        )}

        {/* it would cover a corner of their screen */}
        {myPicture && !theirs?.screen && (
          <Picture
            track={myPicture}
            aria-label="Your picture"
            className={`absolute right-2 bottom-2 w-1/4 max-w-48 rounded-field border-2 border-accent ${mine.screen ? "" : "-scale-x-100"}`}
          />
        )}
      </div>

      <div className="flex shrink-0 justify-center gap-2 border-t border-base-300 p-2">
        {CONTROLS.filter(({ kind }) => kind !== "screen" || canShareScreen).map(({ kind, name, OnIcon, OffIcon }) => {
          const isOn = call.isOn(kind);
          const Icon = isOn ? OnIcon : OffIcon;
          // a closed microphone and an open screen are easy to forget
          const color = kind === "screen" ? isOn && "btn-accent" : !isOn && "btn-soft btn-error";
          return (
            <button
              key={kind}
              onClick={() => toggle(kind)}
              className={`btn btn-circle ${color || ""}`}
              title={`Turn ${isOn ? "off" : "on"} ${name}`}
            >
              <Icon className="size-5" />
            </button>
          );
        })}
        <button onClick={() => navigate("/dashboard")} className="btn btn-circle btn-error" title="Leave the session">
          <PhoneOffIcon className="size-5" />
        </button>
      </div>
    </section>
  );
}

export default memo(VideoCall);
