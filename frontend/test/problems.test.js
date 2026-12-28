import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { execPath } from "node:process";
import { test } from "node:test";
import { loadPyodide } from "pyodide";
import { PROBLEMS } from "../src/data/problems.js";

const SOLUTIONS = {
  "two-sum": "for (let i = 0; ; i++) for (let j = i + 1; j < nums.length; j++) if (nums[i] + nums[j] === target) return [i, j];",
  "reverse-string": "s.reverse();",
  "valid-palindrome": "const t = s.toLowerCase().replace(/[^a-z0-9]/g, ''); return t === [...t].reverse().join('');",
  "maximum-subarray": "let sum = 0, best = -Infinity; for (const n of nums) best = Math.max(best, (sum = Math.max(n, sum + n))); return best;",
  "container-with-most-water":
    "return Math.max(...height.flatMap((a, i) => height.map((b, j) => Math.abs(i - j) * Math.min(a, b))));",
};
const PYTHON_SOLUTIONS = {
  "two-sum": "return next([i, j] for i in range(len(nums)) for j in range(i + 1, len(nums)) if nums[i] + nums[j] == target)",
  "reverse-string": "s.reverse()",
  "valid-palindrome": "t = [c for c in s.lower() if c.isalnum()]; return t == t[::-1]",
  "maximum-subarray": "return max(sum(nums[i:j]) for i in range(len(nums)) for j in range(i + 1, len(nums) + 1))",
  "container-with-most-water": "return max(abs(i - j) * min(a, b) for i, a in enumerate(height) for j, b in enumerate(height))",
};
const python = await loadPyodide();
const withoutSpaces = (text) => text.replace(/[^\S\n]/g, "").trim();

for (const problem of Object.values(PROBLEMS)) {
  test(`${problem.id}: a correct solution prints the expected output`, () => {
    const code = problem.starterCode.javascript.replace("// Write your solution here", () => SOLUTIONS[problem.id]);
    const output = execFileSync(execPath, ["-e", code], { encoding: "utf8" });

    assert.equal(withoutSpaces(output), withoutSpaces(problem.expectedOutput.javascript));
  });

  test(`${problem.id}: a correct Python solution prints the expected output`, () => {
    const code = problem.starterCode.python.replace("# Write your solution here", () => PYTHON_SOLUTIONS[problem.id]);
    let output = "";
    python.setStdout({ batched: (line) => (output += `${line}\n`) });
    python.runPython(code);

    assert.equal(output.trim(), problem.expectedOutput.python);
  });
}
