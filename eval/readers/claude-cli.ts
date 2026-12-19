import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { modelSchema, retryPrompt, SYSTEM_PROMPT, userPrompt } from "../../lib/prompt";
import { parseFacts, type Reader } from "../../lib/readers/types";

/** Claude Haiku through the local Claude Code login. For testing only; never deployed. */
export const haikuReader: Reader = {
  name: "claude-haiku-5-5",
  read(request, signal, retry) {
    const args = [
      "-p", "--model", "claude-haiku-5-5", "--effort", "low", "--tools", "", "--safe-mode", "--strict-mcp-config",
      "--no-session-persistence", "--system-prompt", SYSTEM_PROMPT, "--output-format", "json",
      "--json-schema", JSON.stringify(modelSchema(request)),
    ];
    return new Promise((resolve, reject) => {
      // Run outside the project so its hooks and settings don't apply.
      const child = spawn("claude", args, { cwd: tmpdir(), signal });
      let out = "";
      let err = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      child.on("error", reject);
      child.on("close", (code) => {
        try {
          const result = JSON.parse(out) as { structured_output?: unknown; result?: string };
          if (!result.structured_output) throw new Error(`no structured output: ${result.result ?? ""}`);
          resolve(parseFacts(request, JSON.stringify(result.structured_output)));
        } catch (error) {
          reject(new Error(`claude exited ${code}: ${String(error).slice(0, 400)} ${err.slice(0, 200)}`));
        }
      });
      child.stdin.on("error", () => {});
      child.stdin.end(retry ? retryPrompt(request, retry.previous, retry.problems) : userPrompt(request));
    });
  },
};
