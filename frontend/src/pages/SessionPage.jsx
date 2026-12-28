import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useNavigate, useParams } from "react-router";
import { useEndSession, useJoinSession, useSessionById } from "../hooks/useSessions";
import { useUser } from "../hooks/useUser";
import { PROBLEMS } from "../data/problems";
import { executeCode } from "../lib/executeCode";
import { LiveSession } from "../lib/live";
import Navbar from "../components/Navbar";
import { Panel, PanelGroup } from "react-resizable-panels";
import Avatar from "../components/Avatar";
import ChatPanel from "../components/ChatPanel";
import Choice from "../components/Choice";
import CodeEditorPanel from "../components/CodeEditorPanel";
import Dialog from "../components/Dialog";
import OutputPanel from "../components/OutputPanel";
import ProblemDescription from "../components/ProblemDescription";
import ResizeHandle from "../components/ResizeHandle";
import VideoCall from "../components/VideoCall";

import { useChat } from "../hooks/useChat";
import useCollaborativeCode from "../hooks/useCollaborativeCode";
import { useLiveConnection } from "../hooks/useLiveConnection";
import { useTitle } from "../hooks/useTitle";

const WORK = [
    { value: "problem", label: "Problem" },
    { value: "code", label: "Code" },
];
const hideUnless = (isShown, className) => (isShown ? "" : className);
const SIDE_SIZE = window.innerWidth < 1024 ? 36 : 28; // percent for call and chat, which need about 290px on a tablet too

function SessionPage() {
    const navigate = useNavigate();
    const { id } = useParams();
    const { user } = useUser();
    const [output, setOutput] = useState(null);
    const [isRunning, setIsRunning] = useState(false);
    const autoJoinSessionIdRef = useRef(null);
    const endDialog = useRef(null);
    // Everything stays on the page all the time, and CSS hides what has no room. So neither the call nor the editor ever restarts.
    const [view, setView] = useState("call"); // what a phone shows: problem, code, call or chat
    const [work, setWork] = useState("problem"); // problem or code, where there is no room for both

    const { data: sessionData, isLoading: loadingSession, isLoadingError, error, refetch } = useSessionById(id);

    const joinSessionMutation = useJoinSession();
    const endSessionMutation = useEndSession();
    const { mutate: joinSession } = joinSessionMutation;

    const session = sessionData?.session;
    useTitle(session?.problem);
    const isHost = session?.host?._id === user?._id;
    const isParticipant = session?.participant?._id === user?._id;
    const isMember = session?.status === "active" && (isHost || isParticipant);

    const live = useMemo(() => new LiveSession(id), [id]);
    const chat = useChat(live, user?._id);

    const problemData = session?.problem
        ? Object.values(PROBLEMS).find((p) => p.title === session.problem)
        : null;

    const {
        code,
        getCode,
        handleCodeChange,
        handleCursorChange,
        remoteCursors,
        changeLanguage,
        resetCode,
        selectedLanguage,
    } = useCollaborativeCode({
        live,
        starterCodeByLanguage: problemData?.starterCode,
        userId: user?._id,
    });

    // after the code sync, which must not miss the first message
    const people = useLiveConnection(live, isMember, refetch);
    const otherPerson = people.find((person) => person.id !== user?._id);

    useEffect(() => {
        if (!session || !user || loadingSession) return;
        if (isHost || isParticipant) return;
        if (session.status === "completed") return; // Don't try to join completed sessions
        if (autoJoinSessionIdRef.current === id) return; // One try per visit

        autoJoinSessionIdRef.current = id;
        joinSession(id, {
            onSuccess: refetch,
            onError: () => navigate("/dashboard", { replace: true }), // useJoinSession shows the reason
        });
    }, [session, user, loadingSession, isHost, isParticipant, id, joinSession, navigate, refetch]);

    useEffect(() => {
        if (session?.status !== "completed") return;
        toast("This session has ended.", { id: "session-closed" });
        navigate("/dashboard", { replace: true });
    }, [session?.status, navigate]);

    useEffect(() => {
        if (!isLoadingError) return;
        toast.error(error.response?.data?.message || "Could not load this session.", { id: "session-closed" });
        navigate("/dashboard", { replace: true });
    }, [error, isLoadingError, navigate]);

    const handleLanguageChange = useCallback((e) => {
        changeLanguage(e.target.value);
        setOutput(null);
    }, [changeLanguage]);

    const handleResetCode = useCallback(() => {
        resetCode();
        setOutput(null);
    }, [resetCode]);

    const handleRunCode = useCallback(async () => {
        setIsRunning(true);
        setOutput(null);
        const result = await executeCode(selectedLanguage, getCode());
        setOutput(result);
        setIsRunning(false);
    }, [getCode, selectedLanguage]);

    const handleEndSession = () => endSessionMutation.mutate(id, { onSuccess: () => navigate("/dashboard") });

    const changeView = (next) => {
        if (view === "chat") chat.markSeen();
        setView(next);
        if (WORK.some(({ value }) => value === next)) setWork(next);
    };
    const isWork = view === work;

    return (
        <div className="flex h-dvh flex-col">
            <Navbar>
                <Choice
                    name="View"
                    options={[
                        ...WORK,
                        { value: "call", label: "Call" },
                        { value: "chat", label: chat.unread && view !== "chat" ? `Chat (${chat.unread} new)` : "Chat" },
                    ]}
                    value={view}
                    onChange={changeView}
                    className="order-last w-full md:hidden"
                />
                <Choice name="Left side" options={WORK} value={work} onChange={changeView} className="max-md:hidden xl:hidden" />

                <div className="ml-auto flex items-center gap-3">
                    <p aria-live="polite" className="sr-only">
                        {people.length > 1 ? `${people.length} participants` : "1 participant"}
                    </p>
                    <div className="flex -space-x-1.5">
                        {[session?.host, session?.participant].filter(Boolean).map((person) => {
                            const isHere = people.some(({ id }) => id === person._id);
                            return (
                                <span
                                    key={person._id}
                                    title={`${person.name} is ${isHere ? "here" : "away"}`}
                                    className={`rounded-full ring-2 ring-base-100 ${hideUnless(isHere, "opacity-40 grayscale")}`}
                                >
                                    <Avatar person={person} />
                                </span>
                            );
                        })}
                    </div>
                    {isHost && session.status === "active" && (
                        <button
                            onClick={() => endDialog.current.showModal()}
                            disabled={endSessionMutation.isPending}
                            className="btn btn-soft text-sm btn-error btn-sm"
                        >
                            End session
                        </button>
                    )}
                </div>
            </Navbar>

            <main className="min-h-0 flex-1">
                <PanelGroup direction="horizontal">
                    <Panel defaultSize={100 - SIDE_SIZE} minSize={40} className={hideUnless(isWork, "max-md:hidden")}>
                        <PanelGroup direction="horizontal">
                            <Panel defaultSize={36} minSize={20} className={hideUnless(work === "problem", "max-xl:hidden")}>
                                {problemData ? (
                                    <ProblemDescription problem={problemData} />
                                ) : (
                                    <h1 className="p-4 font-semibold">{session?.problem}</h1>
                                )}
                            </Panel>

                            <ResizeHandle className="max-xl:hidden" />

                            <Panel defaultSize={64} minSize={30} className={hideUnless(work === "code", "max-xl:hidden")}>
                                <PanelGroup direction="vertical">
                                    <Panel defaultSize={70} minSize={30}>
                                        <CodeEditorPanel
                                            selectedLanguage={selectedLanguage}
                                            code={code}
                                            isRunning={isRunning}
                                            onLanguageChange={handleLanguageChange}
                                            onCodeChange={handleCodeChange}
                                            onCursorChange={handleCursorChange}
                                            onRunCode={handleRunCode}
                                            onReset={handleResetCode}
                                            remoteCursors={remoteCursors}
                                        />
                                    </Panel>

                                    <ResizeHandle />

                                    <Panel defaultSize={30} minSize={15}>
                                        <OutputPanel output={output} isRunning={isRunning} />
                                    </Panel>
                                </PanelGroup>
                            </Panel>
                        </PanelGroup>
                    </Panel>

                    <ResizeHandle className="max-md:hidden" />

                    <Panel defaultSize={SIDE_SIZE} minSize={20} className={`md:min-w-72 ${hideUnless(!isWork, "max-md:hidden")}`}>
                        <PanelGroup direction="vertical">
                            <Panel defaultSize={50} minSize={30} className={hideUnless(view !== "chat", "max-md:hidden")}>
                                {isMember && <VideoCall live={live} isHost={isHost} name={otherPerson?.name} />}
                            </Panel>

                            <ResizeHandle className="max-md:hidden" />

                            <Panel defaultSize={50} minSize={25} className={hideUnless(view === "chat", "max-md:hidden")}>
                                <ChatPanel chat={chat} people={[session?.host, session?.participant]} userId={user?._id} />
                            </Panel>
                        </PanelGroup>
                    </Panel>
                </PanelGroup>
            </main>

            <Dialog ref={endDialog} title="End this session?">
                <p className="mt-2 text-base-content/70">The call stops, and the code and the chat are deleted for both of you.</p>
                <form method="dialog" className="modal-action">
                    <button className="btn btn-ghost">Keep going</button>
                    <button onClick={handleEndSession} className="btn btn-error">
                        End session
                    </button>
                </form>
            </Dialog>
        </div>
    );
}

export default SessionPage;
