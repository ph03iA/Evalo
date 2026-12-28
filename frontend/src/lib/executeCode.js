import axiosInstance from "./axios";
import { runInBrowser } from "./runInBrowser";

/**
 * Runs JavaScript and Python in this browser. Java goes through our backend to Piston.
 * @param {string} language - programming language
 * @param {string} code - source code to execute
 * @returns {Promise<{success:boolean, output?:string, error?: string}>}
 */
export async function executeCode(language, code) {
  try {
    const run =
      language === "java" ? (await axiosInstance.post("/execute", { language, code })).data : await runInBrowser(language, code);

    // The exit code decides: a stopped program has none, and printing to stderr alone is not a failure.
    if (run.code === 0) return { success: true, output: run.stdout || "No output", error: run.stderr };

    const reason = run.signal
      ? "The program was stopped: it ran too long, used too much memory or printed too much."
      : `The program ended with exit code ${run.code}.`;

    return { success: false, output: run.stdout, error: `${run.stderr}\n${reason}`.trim() };
  } catch (error) {
    return {
      success: false,
      error: error.response?.data?.message || `Failed to execute code: ${error.message}`,
    };
  }
}
