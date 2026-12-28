import { SendIcon } from "lucide-react";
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
    <section aria-label="Chat" className="flex h-full flex-col">
      <h2 className="flex h-10 shrink-0 items-center border-b border-base-300 px-4 text-sm font-semibold max-md:hidden">Chat</h2>

      {/* reversed, so the browser keeps the newest message in view */}
      <div tabIndex={0} className="flex flex-1 flex-col-reverse overflow-y-auto">
        <div role="log" className="space-y-3 p-4 text-sm">
          {chat.messages.length === 0 && (
            <p className="text-base-content/70">No messages yet. The chat is deleted when the session ends.</p>
          )}
          {chat.messages.map(({ from, text, at }, index) => {
            const isMine = from === userId;
            return (
              <div key={index} className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                <span className="mb-1 text-xs text-base-content/70">
                  {isMine ? "You" : people.find((person) => person?._id === from)?.name}, {timeOf(at)}
                </span>
                <p
                  className={`max-w-full rounded-field px-3 py-2 whitespace-pre-wrap wrap-anywhere ${
                    isMine ? "bg-accent/15" : "bg-secondary/20"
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
        className="flex shrink-0 items-end gap-2 border-t border-base-300 p-2"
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
          rows={1}
          maxLength={MAX_LENGTH}
          aria-label="Message"
          placeholder="Write a message"
          className="textarea field-sizing-content max-h-32 min-h-(--size) min-w-0 flex-1 resize-none [--size:calc(var(--size-field)*10)]"
        />
        <button type="submit" disabled={!draft.trim()} className="btn btn-square btn-primary" title="Send">
          <SendIcon className="size-4" />
        </button>
      </form>
    </section>
  );
}

export default ChatPanel;
