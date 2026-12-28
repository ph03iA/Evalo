import { CircleCheck, CircleX, Loader2 } from "lucide-react";

/** `output.isCorrect` is only known where an expected result exists. */
const resultOf = ({ success, isCorrect }) => {
  if (!success) return "Error";
  if (isCorrect === undefined) return "Finished";
  return isCorrect ? "Tests passed" : "Tests failed";
};

function OutputPanel({ output, isRunning }) {
  const isGood = output?.success && output.isCorrect !== false;

  return (
    <section aria-label="Output" className="flex h-full flex-col bg-base-100">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-base-300 px-4 text-sm">
        <h2 className="font-semibold">Output</h2>
        <p aria-live="polite" className="flex items-center gap-1.5 font-medium">
          {isRunning && (
            <>
              <Loader2 className="size-4 animate-spin" />
              Running
            </>
          )}
          {output && (
            <span className={`flex items-center gap-1.5 ${isGood ? "text-success" : "text-error"}`}>
              {isGood ? <CircleCheck className="size-4" /> : <CircleX className="size-4" />}
              {resultOf(output)}
            </span>
          )}
        </p>
      </div>

      <div tabIndex={0} className="flex-1 space-y-3 overflow-auto p-4 font-mono text-sm leading-relaxed">
        {!output && !isRunning && <p className="font-sans text-base-content/70">Run your code to see what it prints.</p>}
        {output?.error && <pre className="whitespace-pre-wrap text-error wrap-anywhere">{output.error}</pre>}
        {output?.output && <pre className="whitespace-pre-wrap wrap-anywhere">{output.output}</pre>}
      </div>
    </section>
  );
}

export default OutputPanel;
