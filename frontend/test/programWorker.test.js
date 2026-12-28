import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import util from "node:util";
import vm from "node:vm";

const workerCode = readFileSync(new URL("../src/lib/programWorker.js", import.meta.url), "utf8");
const inspectCode = readFileSync(new URL("../node_modules/node-inspect-extracted/dist/inspect.js", import.meta.url), "utf8");

// a small stand-in for the worker that the browser starts
const runJavaScript = (code) =>
  new Promise((resolve) => {
    const run = { stdout: "", stderr: "" };
    const listeners = {};
    const guarded = (callback) => () => {
      try {
        callback();
      } catch (error) {
        listeners.error({ error });
      }
    };
    const worker = vm.createContext({
      console: {},
      setTimeout: (callback, ms) => setTimeout(guarded(callback), ms),
      setInterval: (callback, ms) => setInterval(guarded(callback), ms),
      clearTimeout,
      addEventListener: (name, listener) => (listeners[name] = listener),
      Blob: function ([text]) {
        this.text = text;
      },
      URL: { createObjectURL: (blob) => blob.text },
      importScripts: (text) => vm.runInContext(text, worker, { filename: "blob:worker" }),
    });
    worker.self = worker;
    const port = {
      postMessage: ({ stdout = "", stderr = "", code }) => {
        run.stdout += stdout;
        run.stderr += stderr;
        if (code !== undefined) resolve({ ...run, code });
      },
    };

    vm.runInContext(workerCode, worker, { filename: "blob:worker" });
    worker.onmessage({ data: { language: "javascript", code, files: { "inspect.js": inspectCode } }, ports: [port] });
  });

test("console.log prints exactly like Node", async () => {
  const values = `[1, 2, 3, 4, 5, 6, 7, 8], { a: { b: { c: { d: 1 } } } }, new Map([["x", [1]]]), "it's", ["it's"], null, -0, 10n`;
  const { stdout, code } = await runJavaScript(`console.log(${values}); console.log("%s is %d", "Ann", 5); console.error("side")`);

  assert.equal(stdout, `${util.format(...vm.runInThisContext(`[${values}]`))}\nAnn is 5\n`);
  assert.equal(code, 0);
});

test("a program ends when its last timer is done, not earlier", async () => {
  const { stdout, code } = await runJavaScript(`
    let ticks = 0;
    const interval = setInterval(() => { console.log("tick"); if (++ticks === 2) clearInterval(interval); }, 5);
    setTimeout(() => console.log("last"), 40);
    clearTimeout(setTimeout(() => console.log("never"), 5));`);

  assert.equal(stdout, "tick\ntick\nlast\n");
  assert.equal(code, 0);
});

test("an error ends the program with code 1 and names the line", async () => {
  const { stdout, stderr, code } = await runJavaScript(`console.log("before");\n\nnull.x;`);

  assert.equal(stdout, "before\n");
  assert.match(stderr, /TypeError: Cannot read properties of null \(reading 'x'\)\n {4}at main\.js:3:6\n/);
  assert.doesNotMatch(stderr, /blob:/);
  assert.equal(code, 1);
});
