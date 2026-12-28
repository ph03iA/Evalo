import { PROBLEMS } from "../data/problems";
import Difficulty from "./Difficulty";

const EXAMPLE_PARTS = [
  ["Input", "input"],
  ["Output", "output"],
  ["Note", "explanation"],
];

/** With `onProblemChange` the title is a list to pick another problem. */
function ProblemDescription({ problem, onProblemChange }) {
  const { title, difficulty, description, examples, constraints } = problem;

  return (
    <section className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-base-300 px-4">
        <h1 className={onProblemChange ? "sr-only" : "truncate font-semibold"}>{title}</h1>
        {onProblemChange && (
          <select
            value={problem.id}
            onChange={(event) => onProblemChange(event.target.value)}
            aria-label="Problem"
            className="select -ml-3 w-auto min-w-0 select-ghost text-base font-semibold select-sm"
          >
            {Object.values(PROBLEMS).map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        )}
        <Difficulty level={difficulty} />
      </div>

      <div tabIndex={0} className="flex-1 space-y-8 overflow-y-auto p-4 leading-relaxed sm:p-6">
        <div className="space-y-3">
          {[description.text, ...description.notes].map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>

        <section>
          <h2 className="mb-3 font-semibold">Examples</h2>
          <div className="space-y-3">
            {examples.map((example) => (
              <dl key={example.input} className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-box bg-base-200 p-4 text-sm">
                {EXAMPLE_PARTS.filter(([, part]) => example[part]).map(([label, part]) => (
                  <div key={part} className="contents">
                    <dt className="text-base-content/70">{label}</dt>
                    <dd className={part === "explanation" ? "" : "font-mono wrap-anywhere"}>{example[part]}</dd>
                  </div>
                ))}
              </dl>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-3 font-semibold">Constraints</h2>
          <ul className="list-disc space-y-1 pl-5 font-mono text-sm marker:text-base-content/40">
            {constraints.map((constraint) => (
              <li key={constraint}>{constraint}</li>
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}

export default ProblemDescription;
