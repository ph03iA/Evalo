import { SendIcon, XIcon } from "lucide-react";
import { useState } from "react";

const MAX_LENGTH = 4000;

// split keeps the links, so every second part is one
const withLinks = (text) =>
  text.split(/(https?:\/\/\S+)/).map((part, index) =>
    index % 2 ? (
      <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="underline break-all">
        {part}
      </a>
    ) : (
      part
    )
  );

const timeOf = (at) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** `people` are the members of the session, for the names. */
function ChatPanel({ chat, people, userId }) {
  const [draft, setDraft] = useState("");

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    chat.send(text);
    setDraft("");
  };

  return (
    <section
      aria-label="Session chat"
      className="w-80 shrink-0 flex flex-col rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800"
    >
      <div className="bg-zinc-950 p-3 border-b border-zinc-800 flex items-center justify-between">
        <h3 className="font-semibold text-zinc-200">Session Chat</h3>
        <button
          onClick={chat.toggle}
          className="text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
          title="Close chat"
        >
          <XIcon className="w-5 h-5" />
        </button>
      </div>

      {/* reversed, so the browser keeps the newest message in view */}
      <div className="flex-1 overflow-y-auto flex flex-col-reverse">
        <div role="log" className="p-3 space-y-3">
          {chat.messages.length === 0 && <p className="text-center text-sm text-zinc-500">No messages yet</p>}
          {chat.messages.map(({ from, text, at }, index) => {
            const isMine = from === userId;
            return (
              <div key={index} className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                <span className="text-xs text-zinc-500 mb-1">
                  {isMine ? "You" : people.find((person) => person?._id === from)?.name}, {timeOf(at)}
                </span>
                <p
                  className={`max-w-full px-3 py-2 rounded-lg text-sm whitespace-pre-wrap wrap-anywhere ${
                    isMine ? "bg-emerald-500/20 text-emerald-100" : "bg-zinc-800 text-zinc-200"
                  }`}
                >
                  {withLinks(text)}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        className="p-3 border-t border-zinc-800 flex items-end gap-2"
      >
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            // while composing (Hindi, Chinese, ...), Enter only confirms the word
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            send();
          }}
          autoFocus
          rows={1}
          maxLength={MAX_LENGTH}
          aria-label="Message"
          placeholder="Write a message"
          className="flex-1 min-w-0 max-h-32 field-sizing-content resize-none px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="p-2.5 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          title="Send"
        >
          <SendIcon className="w-4 h-4" />
        </button>
      </form>
    </section>
  );
}

export default ChatPanel;
