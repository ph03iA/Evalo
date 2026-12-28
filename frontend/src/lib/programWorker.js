// Runs one program inside a worker. Nobody imports this file: runInBrowser.js hands its text to a locked frame.
"use strict";

self.onmessage = async ({ data: { language, code, files }, ports: [port] }) => {
  const send = (message) => port.postMessage(message);
  const print = (stream, text) => send({ [stream]: text });
  const urlOf = (file) => URL.createObjectURL(new Blob([file], { type: "text/javascript" }));

  if (language === "javascript") runJavaScript();
  else await runPython();

  // Node's console, timers and exit rules in the browser
  function runJavaScript() {
    self.importScripts(urlOf(files["inspect.js"]));
    const { format, inspect } = self.util;
    const { setTimeout: later, setInterval: repeat, clearTimeout: cancel } = self;

    const printLine = (stream) => (...values) => print(stream, `${format(...values)}\n`);
    for (const name of ["log", "info", "debug", "dir", "table"]) console[name] = printLine("stdout");
    for (const name of ["error", "warn", "trace"]) console[name] = printLine("stderr");

    // like Node, a program ends when no timer is left
    const timers = new Set();
    self.setTimeout = (callback, ms, ...values) => {
      const id = later(() => {
        timers.delete(id);
        callback(...values);
      }, ms);
      timers.add(id);
      return id;
    };
    self.setInterval = (...values) => {
      const id = repeat(...values);
      timers.add(id);
      return id;
    };
    self.clearTimeout = self.clearInterval = (id) => {
      timers.delete(id);
      cancel(id);
    };
    // two rounds, so that a rejected promise is reported first
    const endWhenIdle = () => later(() => later(() => (timers.size ? endWhenIdle() : send({ code: 0 }))));

    const fail = (error, line) => {
      let text = `Uncaught ${inspect(error)}`;
      if (error instanceof Error) {
        const isSyntaxError = error instanceof SyntaxError && line;
        if (isSyntaxError) error.message = error.message.replace(/^Failed to execute 'importScripts'.*?: /, "");
        text = inspect(error);
        if (!text.includes(error.message)) text = `${error}\n${text}`; // Firefox and Safari leave the message out
        text = text.split("\n").filter((row) => !row.includes("blob:")).join("\n"); // rows about this file
        if (isSyntaxError) text = `main.js:${line}\n${code.split("\n")[line - 1]}\n${text}`;
      }
      print("stderr", `${text}\n`);
      send({ code: 1 });
    };
    self.addEventListener("error", (event) => fail(event.error ?? event.message, event.lineno));
    self.addEventListener("unhandledrejection", (event) => fail(event.reason));

    self.global = self;
    self.module = { exports: {} };
    self.exports = self.module.exports;
    self.process = {
      argv: ["node", "main.js"],
      env: {},
      stdout: { write: (text) => (print("stdout", String(text)), true) },
    };
    self.require = (name) => {
      throw new Error(`require("${name}") does not work here, JavaScript runs in the browser without Node's modules`);
    };
    self.fetch = async () => {
      throw new TypeError("fetch failed, programs have no network here");
    };

    send({ started: true });
    // a script of its own, started by a timer, so that errors name the right line
    later(() => self.importScripts(urlOf(`${code}\n//# sourceURL=main.js`)));
    endWhenIdle();
  }

  async function runPython() {
    // Pyodide asks for its files by address, this answers with the ones we already have
    self.fetch = async (url) => new Response(files[String(url).split("/").pop()]);
    const [{ loadPyodide }, { default: createPyodideModule }] = await Promise.all([
      import(urlOf(files["pyodide.mjs"])),
      import(urlOf(files["pyodide.asm.mjs"])),
    ]);
    const python = await loadPyodide({ indexURL: "https://files/", createPyodideModule });

    const writer = (stream) => {
      const decoder = new TextDecoder();
      return {
        write: (bytes) => {
          print(stream, decoder.decode(bytes, { stream: true }));
          return bytes.length;
        },
      };
    };
    python.setStdout(writer("stdout"));
    python.setStderr(writer("stderr"));
    python.setStdin({ stdin: () => null }); // input() ends with EOFError
    python.FS.writeFile("main.py", code);

    send({ started: true });
    send({ code: await python.runPythonAsync(PYTHON_MAIN) });
  }
};

// returns the exit code, and leaves the rows about this file out of the error text
const PYTHON_MAIN = `
import runpy, sys, traceback

def main():
    try:
        runpy.run_path("main.py", run_name="__main__")
    except SystemExit as error:
        if error.code is None or isinstance(error.code, int):
            return error.code or 0
        print(error.code, file=sys.stderr)
        return 1
    except BaseException as error:
        rows = error.__traceback__
        while rows and rows.tb_frame.f_code.co_filename != "main.py":
            rows = rows.tb_next
        traceback.print_exception(error.with_traceback(rows))
        return 1
    finally:
        sys.stdout.flush()
    return 0

main()
`;
