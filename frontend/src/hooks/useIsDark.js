import { useSyncExternalStore } from "react";

const dark = window.matchMedia("(prefers-color-scheme: dark)");

const subscribe = (onChange) => {
  dark.addEventListener("change", onChange);
  return () => dark.removeEventListener("change", onChange);
};

/** Whether the visitor's computer is set to dark. Only for what CSS cannot reach, like the code editor. */
export const useIsDark = () => useSyncExternalStore(subscribe, () => dark.matches);
