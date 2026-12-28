import { useEffect } from "react";

/** The name of the page in the browser tab. */
export const useTitle = (title) => {
  useEffect(() => {
    document.title = title ? `${title} - Evalo` : "Evalo";
  }, [title]);
};
