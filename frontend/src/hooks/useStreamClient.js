import { useState, useEffect } from "react";
import { StreamChat } from "stream-chat";
import toast from "react-hot-toast";
import { initializeStreamClient, disconnectStreamClient } from "../lib/stream";
import { sessionApi } from "../api/sessions";

// Stream allows one connection per user, so a new one waits until the last one is closed.
let closing = Promise.resolve();

const logCleanupError = (error) => console.error("Cleanup error:", error);

function useStreamClient(session, loadingSession, isHost, isParticipant) {
  const [streamClient, setStreamClient] = useState(null);
  const [call, setCall] = useState(null);
  const [chatClient, setChatClient] = useState(null);
  const [channel, setChannel] = useState(null);
  const [isInitializingCall, setIsInitializingCall] = useState(true);

  const callId = session?.callId;
  const sessionStatus = session?.status;

  useEffect(() => {
    if (!callId || loadingSession || (!isHost && !isParticipant) || sessionStatus === "completed") return;

    let videoCall = null;
    let chatClientInstance = null;
    let isCancelled = false;

    const credentials = closing.then(sessionApi.getStreamToken);

    // Video and chat connect side by side and fail on their own: blocked video must not stop the code sync.
    const connect = async (failureMessage, start) => {
      try {
        const { token, userId, userName, userImage } = await credentials;
        if (!isCancelled) await start({ id: userId, name: userName, image: userImage }, token);
      } catch (error) {
        if (isCancelled) return;
        toast.error(failureMessage);
        console.error(failureMessage, error);
      }
    };

    connect("Failed to join video call", async (user, token) => {
      const client = await initializeStreamClient(user, token);
      if (isCancelled) return;

      videoCall = client.call("default", callId);
      await videoCall.join({ create: true });
      if (isCancelled) return;
      setStreamClient(client);
      setCall(videoCall);
    }).finally(() => {
      if (!isCancelled) setIsInitializingCall(false);
    });

    connect("Code sync and chat are not connected. Refresh the page to try again.", async (user, token) => {
      chatClientInstance = StreamChat.getInstance(import.meta.env.VITE_STREAM_API_KEY);
      await chatClientInstance.connectUser(user, token);
      if (isCancelled) return;

      const chatChannel = chatClientInstance.channel("messaging", callId);
      await chatChannel.watch();
      if (isCancelled) return;
      setChatClient(chatClientInstance);
      setChannel(chatChannel);
    });

    // cleanup - performance reasons
    return () => {
      isCancelled = true;
      setStreamClient(null);
      setCall(null);
      setChatClient(null);
      setChannel(null);
      setIsInitializingCall(true);

      const previous = closing;
      closing = (async () => {
        await previous;
        // Each step on its own: leave() throws when the user already hung up, and the rest must still close.
        await videoCall?.leave().catch(logCleanupError);
        await chatClientInstance?.disconnectUser().catch(logCleanupError);
        await disconnectStreamClient();
      })();
    };
  }, [callId, loadingSession, isHost, isParticipant, sessionStatus]);

  return {
    streamClient,
    call,
    chatClient,
    channel,
    isInitializingCall,
  };
}

export default useStreamClient;
