import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import toast from "react-hot-toast";
import { SharedCode } from "../lib/codeSync";

const CODE_EVENT = "evalo_code_change";
const HELLO_EVENT = "evalo_code_request";
const CURSOR_EVENT = "evalo_cursor_change";

const TICK_MS = 200;
// Stream refuses more than 60 events per user per minute. A few go out at once, then one every 1.25 s: at most 8 + 48.
const SEND_COST_MS = 1250;
const BURST_MS = 7 * SEND_COST_MS;
const REPLY_WAIT_MS = 2500;
const FAILURES_BEFORE_WARNING = 3;
const REMOTE_CURSOR_TTL_MS = 15000;

const createClientId = () => {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return `client_${Date.now()}_${Math.random().toString(36).slice(2)}`;
};

const dropStaleCursors = (cursors) => {
    const isFresh = (cursor) => Date.now() - cursor.updatedAt < REMOTE_CURSOR_TTL_MS;
    return cursors.every(isFresh) ? cursors : cursors.filter(isFresh);
};

function useCollaborativeCode({ channel, documentId, starterCodeByLanguage, userId, userName = "User" }) {
    const [shared] = useState(() => new SharedCode(createClientId()));
    // What the editor must show. Local typing does not pass through here.
    const [shown, setShown] = useState({ text: shared.text, language: shared.language });
    const [remoteCursors, setRemoteCursors] = useState([]);

    const cursorRef = useRef(null);
    const cursorMovedRef = useRef(false);

    // A new object every time, so the editor is overwritten even when the text equals the last one shown.
    const show = useCallback(() => setShown({ text: shared.text, language: shared.language }), [shared]);

    const getCode = useCallback(() => shared.text, [shared]);
    const handleCodeChange = useCallback((nextCode) => shared.edit(nextCode), [shared]);
    const handleCursorChange = useCallback((cursor) => {
        cursorRef.current = cursor;
        cursorMovedRef.current = true;
    }, []);

    const changeLanguage = useCallback(
        (nextLanguage) => {
            shared.edit(starterCodeByLanguage?.[nextLanguage] || "", nextLanguage);
            show();
        },
        [shared, show, starterCodeByLanguage]
    );
    const resetCode = useCallback(() => changeLanguage(shared.language), [changeLanguage, shared]);

    useEffect(() => {
        if (!starterCodeByLanguage) return;

        shared.load(starterCodeByLanguage[shared.language] || "");
        show();
    }, [documentId, shared, show, starterCodeByLanguage]);

    useEffect(() => {
        if (!channel || !userId) return;

        let sayHello = true; // tell the other side what we have; if they have something newer they answer with it
        let sendAgain = false; // the other side said hello with an older state
        let holdUntil = 0; // after a hello, wait for the answer before sending our own typing
        let isSending = false;
        let budgetUsedUntil = 0;
        let failures = 0;

        const send = async (type, payload) => {
            isSending = true;
            cursorMovedRef.current = false; // every event carries the cursor
            budgetUsedUntil = Math.max(budgetUsedUntil, Date.now()) + SEND_COST_MS;

            try {
                await channel.sendEvent({
                    ...payload,
                    type,
                    clientId: shared.clientId,
                    cursor: cursorRef.current,
                    name: userName,
                    senderId: userId,
                });
                failures = 0;
                return true;
            } catch (error) {
                console.warn("[code-sync] Unable to send editor sync event:", error.message);
                failures += 1;
                if (failures === FAILURES_BEFORE_WARNING) {
                    toast.error("Your code is not reaching the other person right now. Still trying...", { id: "code-sync" });
                }
                return false;
            } finally {
                isSending = false;
            }
        };

        const sendNext = async () => {
            setRemoteCursors(dropStaleCursors);

            const now = Date.now();
            if (isSending || now < holdUntil || budgetUsedUntil - now > BURST_MS) return;

            if (sayHello) {
                sayHello = false;
                holdUntil = now + REPLY_WAIT_MS;
                if (!(await send(HELLO_EVENT, shared.latest))) sayHello = true;
            } else if (shared.unsent) {
                sendAgain = false;
                if (!(await send(CODE_EVENT, shared.publish()))) shared.unsent = true;
            } else if (sendAgain) {
                sendAgain = false;
                if (!(await send(CODE_EVENT, shared.latest))) sendAgain = true;
            } else if (cursorMovedRef.current) {
                if (!(await send(CURSOR_EVENT))) cursorMovedRef.current = true;
            }
        };

        const subscription = channel.on((event) => {
            if (event.clientId === shared.clientId) return;

            if (event.type === CODE_EVENT || event.type === HELLO_EVENT) {
                holdUntil = 0;
                // Synchronous: a key pressed before React renders would overwrite the text that just arrived.
                if (shared.receive(event)) flushSync(show);
                if (event.type === HELLO_EVENT && shared.isAheadOf(event)) sendAgain = true;
            }

            if (event.senderId === userId) return; // my own second tab: same code, but not a second cursor
            if (event.left) {
                setRemoteCursors((cursors) => cursors.filter((cursor) => cursor.id !== event.senderId));
            } else if (event.cursor) {
                setRemoteCursors((cursors) => [
                    ...cursors.filter((cursor) => cursor.id !== event.senderId),
                    {
                        id: event.senderId,
                        name: event.name || "Participant",
                        position: event.cursor.position,
                        selection: event.cursor.selection,
                        updatedAt: Date.now(),
                    },
                ]);
            }
        });

        // Custom events sent while we were offline are gone, so ask again.
        const recovery = channel.getClient().on("connection.recovered", () => {
            sayHello = true;
        });

        const timer = window.setInterval(sendNext, TICK_MS);

        return () => {
            window.clearInterval(timer);
            subscription.unsubscribe();
            recovery.unsubscribe();
            // one event, because two could arrive in the wrong order and leave a ghost cursor behind
            if (shared.unsent) send(CODE_EVENT, { ...shared.publish(), left: true });
            else send(CURSOR_EVENT, { left: true });
        };
    }, [channel, shared, show, userId, userName]);

    return {
        code: shown,
        getCode,
        handleCodeChange,
        handleCursorChange,
        remoteCursors,
        changeLanguage,
        resetCode,
        selectedLanguage: shown.language,
    };
}

export default useCollaborativeCode;
