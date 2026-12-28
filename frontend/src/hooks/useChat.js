import { useCallback, useEffect, useState } from "react";

/** The chat of a session: a list in the document that both people share. */
export function useChat(live, userId) {
  const [messages, setMessages] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [seen, setSeen] = useState(0);

  useEffect(() => {
    const chat = live.shared.getArray("chat");
    // the other page can put anything into the list, and React breaks on an object
    const show = () => setMessages(chat.toArray().filter((message) => typeof message?.text === "string"));
    show();
    chat.observe(show);
    return () => chat.unobserve(show);
  }, [live]);

  // shortcut: each page writes its own `from`, so the two people have to trust each other. Let the server do it when more can join.
  const send = useCallback(
    (text) => live.shared.getArray("chat").push([{ from: userId, text, at: Date.now() }]),
    [live, userId]
  );
  const toggle = () => {
    setSeen(messages.length);
    setIsOpen(!isOpen);
  };
  const unread = isOpen ? 0 : messages.slice(seen).filter(({ from }) => from !== userId).length;

  return { messages, send, isOpen, toggle, unread };
}
