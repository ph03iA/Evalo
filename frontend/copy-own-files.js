// Runs before every start and build. The browser loads these files by their original names,
// so they are copied into the page instead of being bundled. Git ignores the copies.
import { cpSync, rmSync } from "node:fs";

rmSync("public/vendor", { recursive: true, force: true }); // no leftovers of older versions
cpSync("node_modules/monaco-editor/min/vs", "public/vendor/monaco/vs", { recursive: true });
