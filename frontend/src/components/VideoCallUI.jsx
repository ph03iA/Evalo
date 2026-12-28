import {
    CallControls,
    CallingState,
    SpeakerLayout,
    useCallStateHooks,
  } from "@stream-io/video-react-sdk";
  import { Loader2Icon } from "lucide-react";
  import { memo } from "react";
  import { useNavigate } from "react-router";
  
  import "@stream-io/video-react-sdk/dist/css/styles.css";
  
  function VideoCallUI() {
    const navigate = useNavigate();
    const { useCallCallingState } = useCallStateHooks();
    const callingState = useCallCallingState();
  
    if (callingState === CallingState.JOINING) {
      return (
        <div className="h-full flex items-center justify-center">
          <div className="text-center">
            <Loader2Icon className="w-12 h-12 mx-auto animate-spin text-emerald-400 mb-4" />
            <p className="text-zinc-300">Joining call...</p>
          </div>
        </div>
      );
    }
  
    return (
      <div className="h-full flex flex-col gap-3 relative str-video">
        <div className="flex-1 bg-zinc-950 rounded-xl overflow-hidden relative border border-zinc-800">
          <SpeakerLayout />
        </div>
  
        <div className="bg-zinc-900/80 p-3 rounded-xl border border-zinc-800 flex justify-center">
          <CallControls onLeave={() => navigate("/dashboard")} />
        </div>
      </div>
    );
  }
  
  export default memo(VideoCallUI);
