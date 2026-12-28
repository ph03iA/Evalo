import Editor, { loader } from "@monaco-editor/react";
import { Loader2, Play, RotateCcw } from "lucide-react";
import { memo, useCallback, useEffect, useRef } from "react";
import { LANGUAGE_CONFIG } from "../data/problems";
import { useIsDark } from "../hooks/useIsDark";
import { diffRange } from "../lib/codeSync";

// the editor comes from our own site instead of a CDN, see copy-own-files.js
loader.config({ paths: { vs: "/vendor/monaco/vs" } });

const isTouch = window.matchMedia("(pointer: coarse)").matches;

const EDITOR_OPTIONS = {
    fontSize: isTouch ? 16 : 14, // an iPhone zooms in on anything smaller
    fontFamily: "'JetBrains Mono Variable', monospace",
    "bracketPairColorization.enabled": false,
    showUnused: false,
    wordWrap: isTouch ? "on" : "off",
    lineNumbers: "on",
    lineNumbersMinChars: 3,
    glyphMargin: false,
    overviewRulerBorder: false,
    hideCursorInOverviewRuler: true,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    automaticLayout: true,
    padding: { top: 20 },
    cursorSmoothCaretAnimation: "on",
    renderLineHighlight: "all",
    renderLineHighlightOnlyWhenFocus: true,
    smoothScrolling: true,
    scrollbar: {
        verticalScrollbarSize: 8,
        horizontalScrollbarSize: 8,
    },
};

// the colors of index.css, which the editor cannot read
const THEMES = {
    "evalo-light": {
        base: "vs",
        rules: [
            { token: "keyword", foreground: "7c3aad" },
            { token: "string", foreground: "13733f" },
            { token: "number", foreground: "0e6f80" },
            { token: "comment", foreground: "666d7a" },
        ],
        colors: {
            "editor.background": "#ffffff",
            "editor.foreground": "#191c22",
            "editor.lineHighlightBackground": "#f2f3f5",
            "editor.lineHighlightBorder": "#f2f3f5",
            "editor.selectionBackground": "#2a5bd740",
            "editorCursor.foreground": "#2a5bd7",
            "editorLineNumber.foreground": "#7d838f",
            "editorLineNumber.activeForeground": "#191c22",
        },
    },
    "evalo-dark": {
        base: "vs-dark",
        rules: [
            { token: "keyword", foreground: "c9a6f5" },
            { token: "string", foreground: "83d3a7" },
            { token: "number", foreground: "7fcad8" },
            { token: "comment", foreground: "939ba9" },
        ],
        colors: {
            "editor.background": "#171a20",
            "editor.foreground": "#eceef2",
            "editor.lineHighlightBackground": "#21252d",
            "editor.lineHighlightBorder": "#21252d",
            "editor.selectionBackground": "#86a9ff40",
            "editorCursor.foreground": "#86a9ff",
            "editorLineNumber.foreground": "#6b7280",
            "editorLineNumber.activeForeground": "#eceef2",
        },
    },
};
const defineThemes = (monaco) => {
    for (const [name, theme] of Object.entries(THEMES)) monaco.editor.defineTheme(name, { inherit: true, ...theme });
};

/** `code` is { text }: pass a new object whenever the editor must be overwritten. Typing goes out through onCodeChange. */
function CodeEditorPanel({
    selectedLanguage,
    code,
    isRunning,
    onLanguageChange,
    onCodeChange,
    onCursorChange,
    onRunCode,
    onReset,
    remoteCursors = [],
}) {
    const editorRef = useRef(null);
    const monacoRef = useRef(null);
    const cursorDecorationsRef = useRef(null);
    const cursorDecorationIdsRef = useRef([]);
    const cursorWidgetsRef = useRef(new Map());
    const editorDisposablesRef = useRef([]);
    const isApplyingExternalValueRef = useRef(false);
    const isDark = useIsDark();

    // The editor wrapper keeps the first onMount it gets, so everything it uses must be read from refs.
    const codeRef = useRef(code);
    const onCursorChangeRef = useRef(onCursorChange);
    useEffect(() => {
        onCursorChangeRef.current = onCursorChange;
    }, [onCursorChange]);

    const clampPosition = useCallback((position) => {
        const editor = editorRef.current;
        const model = editor?.getModel();
        if (!model || !position) return null;

        const lineNumber = Math.min(Math.max(Number(position.lineNumber) || 1, 1), model.getLineCount());
        const column = Math.min(Math.max(Number(position.column) || 1, 1), model.getLineMaxColumn(lineNumber));

        return { lineNumber, column };
    }, []);

    const getNormalizedSelectionRange = useCallback((selection, monaco) => {
        if (!selection) return null;

        const startPosition = clampPosition({
            lineNumber: selection.startLineNumber,
            column: selection.startColumn,
        });
        const endPosition = clampPosition({
            lineNumber: selection.endLineNumber,
            column: selection.endColumn,
        });

        if (!startPosition || !endPosition) return null;
        if (startPosition.lineNumber === endPosition.lineNumber && startPosition.column === endPosition.column) {
            return null;
        }

        return new monaco.Range(
            startPosition.lineNumber,
            startPosition.column,
            endPosition.lineNumber,
            endPosition.column
        );
    }, [clampPosition]);

    const updateLocalCursor = useCallback(() => {
        const editor = editorRef.current;
        const position = editor?.getPosition();
        const selection = editor?.getSelection();

        if (!position || !selection) return;

        onCursorChangeRef.current?.({
            position: {
                lineNumber: position.lineNumber,
                column: position.column,
            },
            selection: {
                startLineNumber: selection.startLineNumber,
                startColumn: selection.startColumn,
                endLineNumber: selection.endLineNumber,
                endColumn: selection.endColumn,
            },
        });
    }, []);

    const getCursorWidget = useCallback((cursor) => {
        const monaco = monacoRef.current;

        const existingWidget = cursorWidgetsRef.current.get(cursor.id);
        if (existingWidget) return existingWidget;

        const node = document.createElement("div");
        node.className = "evalo-remote-cursor-label";
        node.textContent = cursor.name;

        const widget = {
            position: cursor.position,
            getId: () => `evalo-remote-cursor-${cursor.id}`,
            getDomNode: () => node,
            getPosition: () => ({
                position: widget.position,
                preference: [
                    monaco.editor.ContentWidgetPositionPreference.ABOVE,
                    monaco.editor.ContentWidgetPositionPreference.EXACT,
                ],
            }),
        };

        cursorWidgetsRef.current.set(cursor.id, widget);
        editorRef.current.addContentWidget(widget);

        return widget;
    }, []);

    const applyExternalValue = useCallback((nextValue) => {
        const editor = editorRef.current;
        const model = editor?.getModel();
        if (!model) return;

        // Replace only what differs, so the local cursor and selection stay on the same code.
        const { start, end, text } = diffRange(model.getValue(), nextValue);
        if (start === end && !text) return;

        isApplyingExternalValueRef.current = true;
        editor.executeEdits("external-sync", [
            {
                range: monacoRef.current.Range.fromPositions(model.getPositionAt(start), model.getPositionAt(end)),
                text,
            },
        ]);
        isApplyingExternalValueRef.current = false;
    }, []);

    useEffect(() => {
        codeRef.current = code;
        applyExternalValue(code.text);
    }, [applyExternalValue, code]);

    useEffect(() => {
        const editor = editorRef.current;
        const monaco = monacoRef.current;
        const model = editor?.getModel();

        if (!editor || !monaco || !model) return;

        const visibleCursorIds = new Set();
        const decorations = [];

        remoteCursors
            .forEach((cursor) => {
                const position = clampPosition(cursor.position);
                if (!position) return;

                visibleCursorIds.add(cursor.id);
                const selectionRange = getNormalizedSelectionRange(cursor.selection, monaco);
                if (selectionRange) {
                    decorations.push({
                        range: selectionRange,
                        options: { className: "evalo-remote-selection" },
                    });
                }

                decorations.push({
                    range: new monaco.Range(position.lineNumber, position.column, position.lineNumber, position.column),
                    options: {
                        beforeContentClassName: "evalo-remote-cursor-caret",
                        stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
                    },
                });

                const widget = getCursorWidget(cursor);
                widget.position = position;
                editor.layoutContentWidget(widget);
                for (const fadeOut of widget.getDomNode().getAnimations()) fadeOut.currentTime = 0; // show the name again
            });

        cursorWidgetsRef.current.forEach((widget, cursorId) => {
            if (!visibleCursorIds.has(cursorId)) {
                editor.removeContentWidget(widget);
                cursorWidgetsRef.current.delete(cursorId);
            }
        });

        if (cursorDecorationsRef.current) {
            cursorDecorationsRef.current.set(decorations);
        } else {
            cursorDecorationIdsRef.current = editor.deltaDecorations(cursorDecorationIdsRef.current, decorations);
        }
    }, [clampPosition, getCursorWidget, getNormalizedSelectionRange, remoteCursors, selectedLanguage]);

    const handleEditorChange = useCallback(
        (value) => {
            if (isApplyingExternalValueRef.current) return;
            onCodeChange?.(value || "");
        },
        [onCodeChange]
    );

    const handleEditorMount = useCallback(
        (editor, monaco) => {
            editorRef.current = editor;
            monacoRef.current = monaco;
            cursorDecorationsRef.current = editor.createDecorationsCollection?.([]);

            // it measured the letters of another font when ours was still loading
            document.fonts.load("1rem 'JetBrains Mono Variable'").then(() => monaco.editor.remeasureFonts());

            // Windows would use CRLF, and then the same code never compares equal on two machines.
            editor.getModel().setEOL(monaco.editor.EndOfLineSequence.LF);
            applyExternalValue(codeRef.current.text);

            editorDisposablesRef.current.forEach((disposable) => disposable.dispose());
            editorDisposablesRef.current = [
                editor.onDidChangeCursorSelection(updateLocalCursor),
                editor.onDidFocusEditorText(updateLocalCursor),
                editor.onDidBlurEditorText(updateLocalCursor),
            ];
        },
        [applyExternalValue, updateLocalCursor]
    );

    const disposeEditorResources = useCallback(() => {
        editorDisposablesRef.current.forEach((disposable) => disposable.dispose());
        cursorWidgetsRef.current.forEach((widget) => editorRef.current?.removeContentWidget(widget));
        cursorWidgetsRef.current.clear();
        cursorDecorationsRef.current?.clear();
    }, []);

    useEffect(() => {
        return disposeEditorResources;
    }, [disposeEditorResources]);

    return (
        <section aria-label="Code" className="flex h-full flex-col">
            <div className="flex h-12 shrink-0 items-center gap-2 border-b border-base-300 px-4">
                <label className="select -ml-3 w-auto select-ghost text-sm font-medium select-sm">
                    <img src={LANGUAGE_CONFIG[selectedLanguage]?.icon} alt="" className="size-4" />
                    <select value={selectedLanguage} onChange={onLanguageChange} aria-label="Language">
                        {Object.entries(LANGUAGE_CONFIG).map(([key, lang]) => (
                            <option key={key} value={key}>
                                {lang.name}
                            </option>
                        ))}
                    </select>
                </label>

                <button onClick={onReset} title="Reset code" aria-label="Reset code" className="btn btn-square ml-auto btn-ghost btn-sm">
                    <RotateCcw className="size-4" />
                </button>
                <button onClick={onRunCode} disabled={isRunning} className="btn text-sm btn-primary btn-sm">
                    {isRunning ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-3.5 fill-current" />}
                    {isRunning ? "Running" : "Run"}
                </button>
            </div>

            <div className="min-h-0 flex-1">
                <Editor
                    language={LANGUAGE_CONFIG[selectedLanguage]?.monacoLang}
                    defaultValue={code.text}
                    onChange={handleEditorChange}
                    theme={isDark ? "evalo-dark" : "evalo-light"}
                    options={EDITOR_OPTIONS}
                    beforeMount={defineThemes}
                    onMount={handleEditorMount}
                />
            </div>
        </section>
    );
}

export default memo(CodeEditorPanel);
