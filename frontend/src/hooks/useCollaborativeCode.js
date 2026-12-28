import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import toast from "react-hot-toast";
import { SharedCode } from "../lib/codeSync";

const CURSOR_MS = 100;
const MAX_CODE_LENGTH = 100_000; // the server refuses much more

function useCollaborativeCode({ live, starterCodeByLanguage, userId }) {
    const shared = useMemo(() => new SharedCode(live.shared, starterCodeByLanguage), [live, starterCodeByLanguage]);
    // What the editor must show. Local typing does not pass through here.
    const [shown, setShown] = useState({ text: "", language: "javascript" });
    const [remoteCursors, setRemoteCursors] = useState([]);

    const cursorRef = useRef(null);
    const cursorMovedRef = useRef(false);

    // A new object every time, so the editor is overwritten even when the text equals the last one shown.
    const show = useCallback(() => setShown({ text: shared.text, language: shared.language }), [shared]);
    useEffect(show, [show]);

    const getCode = useCallback(() => shared.text, [shared]);
    const handleCodeChange = useCallback(
        (nextCode) => {
            if (nextCode.length <= MAX_CODE_LENGTH) return shared.edit(nextCode);
            toast.error("This is too long. 100,000 characters is the limit.", { id: "code-too-long" });
            show();
        },
        [shared, show]
    );
    const handleCursorChange = useCallback((cursor) => {
        cursorRef.current = cursor;
        cursorMovedRef.current = true;
    }, []);

    const changeLanguage = useCallback(
        (language) => {
            shared.changeLanguage(language);
            show();
        },
        [shared, show]
    );
    const resetCode = useCallback(() => {
        shared.reset();
        show();
    }, [shared, show]);

    useEffect(() => {
        const onChange = (_change, origin) => {
            // Synchronous: a key pressed before React renders would overwrite the text that just arrived.
            if (origin === live) flushSync(show);
        };
        live.shared.on("update", onChange);
        return () => live.shared.off("update", onChange);
    }, [live, show]);

    useEffect(() => {
        const listeners = new AbortController();
        const on = (type, listener) => live.addEventListener(type, listener, { signal: listeners.signal });

        on("welcome", () => {
            cursorMovedRef.current = Boolean(cursorRef.current); // the server forgot where I am
        });
        on("people", ({ data: { people } }) => {
            setRemoteCursors(people.filter(({ id, cursor }) => id !== userId && cursor).map(({ id, name, cursor }) => ({ ...cursor, id, name })));
        });
        on("cursor", ({ data: { id, name, cursor } }) => {
            setRemoteCursors((cursors) => [...cursors.filter((other) => other.id !== id), { ...cursor, id, name }]);
        });

        const timer = window.setInterval(() => {
            if (cursorMovedRef.current && live.send({ type: "cursor", cursor: cursorRef.current })) cursorMovedRef.current = false;
        }, CURSOR_MS);

        return () => {
            window.clearInterval(timer);
            listeners.abort();
        };
    }, [live, userId]);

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
