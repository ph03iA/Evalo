import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { initializeStreamClient, disconnectStreamClient } from "../lib/stream";
import { sessionApi } from "../api/sessions";

// Stream allows one connection per user, so a new one waits until the last one is closed.
let closing = Promise.resolve();

const logCleanupError = (error) => console.error("Cleanup error:", error);

function useStreamClient(session, loadingSession, isHost, isParticipant) {
  const [streamClient, setStreamClient] = useState(null);
  const [call, setCall] = useState(null);
  const [isInitializingCall, setIsInitializingCall] = useState(true);

  const callId = session?.callId;
  const sessionStatus = session?.status;

  useEffect(() => {
    if (!callId || loadingSession || (!isHost && !isParticipant) || sessionStatus === "completed") return;

    let videoCall = null;
    let isCancelled = false;

    const join = async () => {
      try {
        const { token, userId, userName, userImage } = await closing.then(sessionApi.getStreamToken);
        if (isCancelled) return;

        const client = await initializeStreamClient({ id: userId, name: userName, image: userImage }, token);
        if (isCancelled) return;

        videoCall = client.call("default", callId);
        await videoCall.join({ create: true });
        if (isCancelled) return;
        setStreamClient(client);
        setCall(videoCall);
      } catch (error) {
        if (isCancelled) return;
        toast.error("Failed to join video call");
        console.error("Failed to join video call", error);
      }
    };
    join().finally(() => {
      if (!isCancelled) setIsInitializingCall(false);
    });

    // cleanup - performance reasons
    return () => {
      isCancelled = true;
      setStreamClient(null);
      setCall(null);
      setIsInitializingCall(true);

      const previous = closing;
      closing = (async () => {
        await previous;
        // Each step on its own: leave() throws when the user already hung up, and the rest must still close.
        await videoCall?.leave().catch(logCleanupError);
        await disconnectStreamClient();
      })();
    };
  }, [callId, loadingSession, isHost, isParticipant, sessionStatus]);

  return {
    streamClient,
    call,
    isInitializingCall,
  };
}

export default useStreamClient;
