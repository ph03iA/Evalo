import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { PROBLEMS } from "../data/problems";
import Navbar from "../components/Navbar";

import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import ProblemDescription from "../components/ProblemDescription";
import OutputPanel from "../components/OutputPanel";
import CodeEditorPanel from "../components/CodeEditorPanel";
import { executeCode } from "../lib/executeCode";

import toast from "react-hot-toast";
import confetti from "canvas-confetti";

function ProblemPage() {
    const { id } = useParams();
    const navigate = useNavigate();

    const currentProblem = Object.values(PROBLEMS).find((problem) => problem.id === id);

    const [selectedLanguage, setSelectedLanguage] = useState("javascript");
    const starterCode = currentProblem?.starterCode[selectedLanguage] || "";

    const [code, setCode] = useState({ text: starterCode }); // what the editor must show, typing goes to typedCodeRef
    const [output, setOutput] = useState(null);
    const [isRunning, setIsRunning] = useState(false);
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
        });

        confetti({
            particleCount: 80,
            spread: 250,
            origin: { x: 0.8, y: 0.6 },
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

        setOutput(result);
        setIsRunning(false);

        // check if code executed successfully and matches expected output

        if (result.success) {
            const expectedOutput = currentProblem.expectedOutput[selectedLanguage];
            const testsPassed = checkIfTestsPassed(result.output, expectedOutput);

            if (testsPassed) {
                triggerConfetti();
                toast.success("All tests passed! Great job!");
            } else {
                toast.error("Tests failed. Check your output!");
            }
        } else {
            toast.error("Code execution failed!");
        }
    };

    if (!currentProblem) return <Navigate to="/problems" replace />;

    return (
        <div className="h-screen bg-[#030303] flex flex-col overflow-hidden">
            <Navbar />

            <div className="flex-1 overflow-hidden p-2">
                <PanelGroup direction="horizontal">
                    {/* left panel- problem desc */}
                    <Panel defaultSize={40} minSize={30}>
                        <div className="h-full overflow-hidden p-1">
                            <ProblemDescription
                                problem={currentProblem}
                                currentProblemId={currentProblem.id}
                                onProblemChange={handleProblemChange}
                                allProblems={Object.values(PROBLEMS)}
                            />
                        </div>
                    </Panel>

                    <PanelResizeHandle className="w-1.5 bg-zinc-800 hover:bg-emerald-500 transition-colors cursor-col-resize rounded-full" />

                    {/* right panel- code editor & output */}
                    <Panel defaultSize={60} minSize={30}>
                        <PanelGroup direction="vertical">
                            {/* Top panel - Code editor */}
                            <Panel defaultSize={70} minSize={30}>
                                <div className="h-full overflow-hidden p-1">
                                    <CodeEditorPanel
                                        selectedLanguage={selectedLanguage}
                                        code={code}
                                        isRunning={isRunning}
                                        onLanguageChange={(e) => setSelectedLanguage(e.target.value)}
                                        onCodeChange={handleCodeChange}
                                        onRunCode={handleRunCode}
                                        onReset={handleResetCode}
                                    />
                                </div>
                            </Panel>

                            <PanelResizeHandle className="h-1.5 bg-zinc-800 hover:bg-emerald-500 transition-colors cursor-row-resize rounded-full" />

                            {/* Bottom panel - Output Panel*/}
                            <Panel defaultSize={30} minSize={20}>
                                <div className="h-full overflow-hidden p-1">
                                    <OutputPanel output={output} />
                                </div>
                            </Panel>
                        </PanelGroup>
                    </Panel>
                </PanelGroup>
            </div>
        </div>
    );
}

export default ProblemPage;   