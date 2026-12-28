// Runs before every start and build. The browser loads these files by their original names,
// so they are copied into the page instead of being bundled. Git ignores the copies.
import { cpSync, rmSync } from "node:fs";

const copy = (from, to) => cpSync(`node_modules/${from}`, `public/vendor/${to}`, { recursive: true });

rmSync("public/vendor", { recursive: true, force: true }); // no leftovers of older versions

copy("monaco-editor/min/vs", "monaco/vs");

// what programs need to run in the browser, see src/lib/runInBrowser.js
copy("node-inspect-extracted/dist/inspect.js", "javascript/inspect.js");
for (const file of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"]) {
  copy(`pyodide/${file}`, `python/${file}`);
}
