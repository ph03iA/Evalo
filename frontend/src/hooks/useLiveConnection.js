import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router";
import { ENDED } from "../lib/live";

const TOAST = { id: "live-connection" };

/**
 * Keeps the live connection open while `isMember` is true. `refetch` loads the session again.
 * Returns the people who are in the session right now.
 */
export function useLiveConnection(live, isMember, refetch) {
  const navigate = useNavigate();
  const [people, setPeople] = useState([]);

  useEffect(() => {
    if (!isMember) return;

    const listeners = new AbortController();
    const on = (type, listener) => live.addEventListener(type, listener, { signal: listeners.signal });

    on("welcome", () => toast.dismiss(TOAST.id));
    on("lost", () => toast.loading("Connection lost. Trying again...", TOAST));
    on("people", ({ data }) => {
      setPeople(data.people);
      refetch(); // somebody new has taken the seat
    });
    on("closed", ({ data: code }) => {
      if (code === ENDED) return refetch(); // the page then says why
      toast("This session is now open in another tab.", { id: "session-closed" });
      navigate("/dashboard", { replace: true });
    });
    live.connect();

    return () => {
      listeners.abort();
      live.close();
      toast.dismiss(TOAST.id);
    };
  }, [live, isMember, navigate, refetch]);

  return people;
}
