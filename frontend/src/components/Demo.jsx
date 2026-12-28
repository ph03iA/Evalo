import { useEffect, useState } from "react";

// `from` is the moment when somebody starts to write the line, one character per moment
const LINES = [
  { text: "function twoSum(nums, target) {" },
  { by: "sam", from: 10, text: "  const seen = new Map();" },
  { by: "sam", from: 40, text: "  for (let i = 0; i < nums.length; i++) {" },
  { by: "sam", from: 90, text: "    const j = seen.get(target - nums[i]);" },
  { by: "sam", from: 140, text: "    if (j !== undefined) return [j, i];" },
  { by: "you", from: 112, text: "    // what if a number appears twice?" },
  { by: "sam", from: 190, text: "    seen.set(nums[i], i);" },
  { text: "  }" },
  { text: "}" },
];
const END = 230;
const MOMENT_MS = 35;

const PEOPLE = {
  sam: { name: "Sam", tag: "bg-secondary text-secondary-content", tile: "bg-secondary/20 text-secondary" },
  you: { name: "You", tag: "bg-accent text-accent-content", tile: "bg-accent/15 text-accent" },
};

function Tag({ person, className = "" }) {
  return <span className={`rounded-selector px-1.5 font-sans text-xs/5 font-semibold ${person.tag} ${className}`}>{person.name}</span>;
}

/** A short film of a session, made of the same parts as the real one. */
function Demo() {
  const [now, setNow] = useState(() => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? END : 0));
  const isOver = now >= END;

  useEffect(() => {
    if (isOver) return;
    const timer = setInterval(() => setNow((moment) => moment + 1), MOMENT_MS);
    return () => clearInterval(timer);
  }, [isOver]);

  const lineOf = (by) => LINES.filter((line) => line.by === by && line.from <= now).sort((a, b) => b.from - a.from)[0];

  return (
    <div
      role="img"
      aria-label="Two people write the same function at the same time, next to their video call."
      className="overflow-hidden rounded-box border border-base-300 sm:flex"
    >
      <div className="min-w-0 flex-1">
        <div className="py-4 font-mono text-[0.75rem]/6 sm:text-[0.8125rem]/6">
          {LINES.map((line, index) => {
            const { by, from = -Infinity, text } = line;
            return (
              <div key={index} className="flex h-6 whitespace-pre">
                <span className="w-8 shrink-0 pr-3 text-right text-base-content/50 sm:w-12 sm:pr-4">{index + 1}</span>
                <span className={by === "you" ? "text-base-content/70" : ""}>{text.slice(0, Math.max(0, now - from))}</span>
                {by && lineOf(by) === line && (
                  <span className={`relative w-0.5 ${PEOPLE[by].tag}`}>
                    <Tag person={PEOPLE[by]} className="absolute top-0 left-1" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex h-11 items-center justify-between border-t border-base-300 px-4 text-sm">
          <span className="font-mono">{isOver ? "[0, 1]" : ""}</span>
          <span className={isOver ? "font-medium text-success" : "text-base-content/70"}>{isOver ? "Tests passed" : "Output"}</span>
        </div>
      </div>

      <div className="flex gap-px border-base-300 bg-base-300 max-sm:border-t sm:w-40 sm:flex-col sm:border-l">
        {Object.values(PEOPLE).map((person) => (
          <div key={person.name} className="relative flex-1 bg-base-100">
            <div className={`flex h-full items-end justify-center ${person.tile}`}>
              <svg viewBox="0 0 96 72" className="w-24 fill-current sm:w-28">
                <circle cx="48" cy="29" r="14" />
                <path d="M18 72c2-18 15-24 30-24s28 6 30 24z" />
              </svg>
            </div>
            <Tag person={person} className="absolute bottom-2 left-2" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default Demo;
