import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { PROBLEMS } from "../data/problems";
import Navbar from "../components/Navbar";

import { Panel, PanelGroup } from "react-resizable-panels";
import Choice from "../components/Choice";
import ResizeHandle from "../components/ResizeHandle";
import ProblemDescription from "../components/ProblemDescription";
import OutputPanel from "../components/OutputPanel";
import CodeEditorPanel from "../components/CodeEditorPanel";
import { useTitle } from "../hooks/useTitle";
import { executeCode } from "../lib/executeCode";

import toast from "react-hot-toast";
import confetti from "canvas-confetti";

const VIEWS = [
    { value: "problem", label: "Problem" },
    { value: "code", label: "Code" },
];

function ProblemPage() {
    const { id } = useParams();
    const navigate = useNavigate();

    const currentProblem = Object.values(PROBLEMS).find((problem) => problem.id === id);

    const [selectedLanguage, setSelectedLanguage] = useState("javascript");
    const starterCode = currentProblem?.starterCode[selectedLanguage] || "";

    const [code, setCode] = useState({ text: starterCode }); // what the editor must show, typing goes to typedCodeRef
    const [output, setOutput] = useState(null);
    const [isRunning, setIsRunning] = useState(false);
    const [view, setView] = useState("problem"); // a small screen shows one at a time
    useTitle(currentProblem?.title);
    const typedCodeRef = useRef(starterCode);
    const runRef = useRef(0); // the run whose result still belongs to the code on screen

    // Scroll to top when navigating to this page
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [id]);

    const showStarterCode = useCallback(() => {
        runRef.current += 1;
        typedCodeRef.current = starterCode;
        setCode({ text: starterCode });
        setOutput(null);
        setIsRunning(false);
    }, [starterCode]);

    // another problem or language: start from its template
    useEffect(() => {
        showStarterCode();
    }, [showStarterCode]);

    const handleCodeChange = useCallback((nextCode) => {
        typedCodeRef.current = nextCode;
    }, []);

    const handleProblemChange = (newProblemId) => navigate(`/problem/${newProblemId}`);

    const handleResetCode = () => {
        showStarterCode();
        toast.success("Code reset to starter template");
    };

    const triggerConfetti = () => {
        confetti({
            particleCount: 80,
            spread: 250,
            origin: { x: 0.2, y: 0.6 },
            disableForReducedMotion: true,
        });

        confetti({
            particleCount: 80,
            spread: 250,
            origin: { x: 0.8, y: 0.6 },
            disableForReducedMotion: true,
        });
    };

    const normalizeOutput = (output) => {
        // normalize output for comparison (trim whitespace, handle different spacing)
        return output
            .trim()
            .split("\n")
            .map((line) =>
                line
                    .trim()
                    // remove spaces after [ and before ]
                    .replace(/\[\s+/g, "[")
                    .replace(/\s+\]/g, "]")
                    // normalize spaces around commas to single space after comma
                    .replace(/\s*,\s*/g, ",")
            )
            .filter((line) => line.length > 0)
            .join("\n");
    };

    const checkIfTestsPassed = (actualOutput, expectedOutput) => {
        const normalizedActual = normalizeOutput(actualOutput);
        const normalizedExpected = normalizeOutput(expectedOutput);

        return normalizedActual == normalizedExpected;
    };

    const handleRunCode = async () => {
        const run = ++runRef.current;
        setIsRunning(true);
        setOutput(null);

        const result = await executeCode(selectedLanguage, typedCodeRef.current);
        if (run !== runRef.current) return; // the problem, language or template changed meanwhile

        const isCorrect = result.success && checkIfTestsPassed(result.output, currentProblem.expectedOutput[selectedLanguage]);
        setOutput({ ...result, isCorrect });
        setIsRunning(false);

        if (isCorrect) {
            triggerConfetti();
            toast.success("All tests passed! Great job!");
        }
    };

    if (!currentProblem) return <Navigate to="/problems" replace />;

    return (
        <div className="flex h-dvh flex-col">
            <Navbar />

            <div className="border-b border-base-300 p-2 lg:hidden">
                <Choice name="View" options={VIEWS} value={view} onChange={setView} />
            </div>

            <main className="min-h-0 flex-1">
                <PanelGroup direction="horizontal">
                    <Panel defaultSize={40} minSize={25} className={view === "problem" ? "" : "max-lg:hidden"}>
                        <ProblemDescription problem={currentProblem} onProblemChange={handleProblemChange} />
                    </Panel>

                    <ResizeHandle className="max-lg:hidden" />

                    <Panel defaultSize={60} minSize={30} className={view === "code" ? "" : "max-lg:hidden"}>
                        <PanelGroup direction="vertical">
                            <Panel defaultSize={70} minSize={30}>
                                <CodeEditorPanel
                                    selectedLanguage={selectedLanguage}
                                    code={code}
                                    isRunning={isRunning}
                                    onLanguageChange={(e) => setSelectedLanguage(e.target.value)}
                                    onCodeChange={handleCodeChange}
                                    onRunCode={handleRunCode}
                                    onReset={handleResetCode}
                                />
                            </Panel>

                            <ResizeHandle />

                            <Panel defaultSize={30} minSize={15}>
                                <OutputPanel output={output} isRunning={isRunning} />
                            </Panel>
                        </PanelGroup>
                    </Panel>
                </PanelGroup>
            </main>
        </div>
    );
}

export default ProblemPage;
