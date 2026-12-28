import workerCode from "./programWorker.js?raw";

const FILES = {
  javascript: ["inspect.js"],
  python: ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"],
};
const LOAD_LIMIT_MS = 60_000;
const RUN_LIMIT_MS = 10_000;
const MAX_OUTPUT = 100_000;

// The page loads the files once and hands them over, because browsers do not cache anything for a locked frame.
const loading = {};
const loadFiles = (language) =>
  (loading[language] ??= Promise.all(
    FILES[language].map(async (name) => {
      const response = await fetch(`/vendor/${language}/${name}`);
      if (!response.ok) throw new Error(`${name} could not be loaded`);
      return [name, await response.blob()];
    })
  ).then(Object.fromEntries, (error) => {
    delete loading[language]; // the next click tries again
    throw error;
  }));

// Two people share the code, so it must never run with the login of the person who clicks Run:
// the sandbox gives the frame no cookies and no access to this page, the policy gives it no network.
const FRAME = `
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:">
  <script>
    onmessage = ({ data: { workerCode, ...program }, ports }) =>
      new Worker(URL.createObjectURL(new Blob([workerCode]))).postMessage(program, ports);
  </script>`;

/**
 * Runs JavaScript or Python in this browser.
 * @returns {Promise<{stdout: string, stderr: string, code: number|null, signal: string|null}>} the same answer as Piston's
 */
export async function runInBrowser(language, code) {
  const files = await loadFiles(language);
  const frame = document.createElement("iframe");
  const { port1: port, port2 } = new MessageChannel();
  frame.sandbox = "allow-scripts";
  frame.srcdoc = FRAME;
  frame.inert = true;
  // invisible, but not display:none, because browsers run hidden frames about 4 times slower
  frame.style.cssText = "position:fixed;width:1px;height:1px;border:0;opacity:0";

  return new Promise((resolve, reject) => {
    const run = { stdout: "", stderr: "", code: null, signal: null };
    let timer = setTimeout(() => end(() => reject(new Error(`${language} did not start, please try again`))), LOAD_LIMIT_MS);
    const end = (settle) => {
      clearTimeout(timer);
      port.close();
      frame.remove(); // this also stops the program
      settle();
    };
    const stop = () => end(() => resolve({ ...run, signal: "SIGKILL" }));

    port.onmessage = ({ data }) => {
      if (data.started) {
        clearTimeout(timer);
        timer = setTimeout(stop, RUN_LIMIT_MS);
      }
      for (const stream of ["stdout", "stderr"]) {
        if (data[stream]) run[stream] = (run[stream] + data[stream]).slice(0, MAX_OUTPUT);
      }
      if (run.stdout.length + run.stderr.length >= MAX_OUTPUT) stop();
      else if ("code" in data) end(() => resolve({ ...run, code: data.code }));
    };
    frame.onload = () => frame.contentWindow.postMessage({ workerCode, language, code, files }, "*", [port2]);
    document.body.append(frame);
  });
}
