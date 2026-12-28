import { ENV } from "../lib/env.js";

// much longer than Piston's own 3 s limit, so an endless loop is reported by Piston and not as a broken runner
const TIMEOUT_MS = 20_000;

// only Java, the browser runs JavaScript and Python itself
export async function executeCode(req, res) {
    const { language, code } = req.body ?? {};

    if (language !== "java" || typeof code !== "string") {
        return res.status(400).json({ message: "Only Java code runs here." });
    }
    if (!ENV.PISTON_URL) {
        return res.status(503).json({ message: "Running Java is not set up on this server yet (PISTON_URL is missing)." });
    }

    try {
        const response = await fetch(`${ENV.PISTON_URL}/execute`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                language,
                version: "15.0.2",
                files: [{ name: "main.java", content: code }],
            }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });

        if (!response.ok) throw new Error(`Piston answered ${response.status}: ${await response.text()}`);

        const { run } = await response.json();
        res.status(200).json(run);
    } catch (error) {
        console.error("Error in executeCode controller", error);
        res.status(502).json({ message: "The code runner is not answering. Please try again." });
    }
}
