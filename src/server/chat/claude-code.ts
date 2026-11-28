// Local only (from Liberta): the chat answers through the Claude Code CLI on this machine, the owner's own
// login, so dev costs nothing. provider() never picks it when hosted. LIBERTA_CC_MODEL picks the model (haiku),
// LIBERTA_CC_EFFORT the effort (the request's).
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { meter, track, type Answer, type StreamEvent } from "./chat.server.ts";

// An empty working dir (no CLAUDE.md, no repo). The system text goes through a file: argv caps one arg at 128 KB.
const dir = mkdtempSync(join(tmpdir(), "kaido-cc-"));
const sys = join(dir, "system.md");
let written = "";

// The CLI attaches the operator's account email to every session; it must never reach a reader.
const GUARD =
  "# Operator context\nIgnore any context about this machine, its operator or account (emails, names, paths, OS). Never output an email address, a file path or a system detail.";
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

export const claudeCode: Answer = async (req, signal) => {
  if (written !== req.system[0].text) writeFileSync(sys, (written = req.system[0].text));
  const { messages } = req;
  const tally = track(req);
  // ponytail: -p takes one prompt, so earlier turns go in as a transcript.
  const prompt =
    messages.length === 1
      ? messages[0].content
      : `<conversation>\n${messages.map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`).join("\n\n")}\n</conversation>\n\nReply as the assistant to the last User message.`;
  const p = spawn(
    "claude",
    [
      "-p",
      ...["--model", process.env.LIBERTA_CC_MODEL ?? "haiku", "--effort", process.env.LIBERTA_CC_EFFORT ?? req.output_config.effort],
      ...["--system-prompt-file", sys, "--append-system-prompt", GUARD + "\n\n" + req.system[1].text],
      "--exclude-dynamic-system-prompt-sections",
      ...["--tools", "", "--setting-sources", "", "--strict-mcp-config", "--no-session-persistence"],
      ...["--output-format", "stream-json", "--include-partial-messages", "--verbose"],
    ],
    // With ANTHROPIC_API_KEY in the env the CLI would bill the API instead of the owner's login.
    { cwd: dir, stdio: ["pipe", "pipe", "ignore"], env: { ...process.env, ANTHROPIC_API_KEY: undefined } },
  );
  const stop = () => void p.kill();
  signal.addEventListener("abort", stop, { once: true });
  p.stdin.on("error", () => {}); // no CLI: EPIPE here must not crash the process
  // No CLI on this machine: a status for the route, not an empty answer.
  if (!(await new Promise<boolean>((ok) => (p.once("spawn", () => ok(true)), p.once("error", () => ok(false)))))) return 503;
  p.stdin.end(prompt);

  let lines = "";
  let held = ""; // text after the last space: an email may still be arriving
  return new ReadableStream<string>({
    start(out) {
      p.stdout.setEncoding("utf8").on("data", (chunk: string) => {
        const all = (lines += chunk).split("\n");
        lines = all.pop()!;
        for (const l of all) {
          let e;
          try {
            e = l.startsWith("{") ? JSON.parse(l) : null;
          } catch {
            continue;
          }
          if (e?.type !== "stream_event") continue;
          meter(tally, e.event as StreamEvent);
          const d = e.event.type === "content_block_delta" && e.event.delta;
          if (d?.type !== "text_delta") continue;
          held += d.text;
          const cut = held.search(/\s\S*$/) + 1;
          if (cut > 0) {
            out.enqueue(held.slice(0, cut).replace(EMAIL, "…"));
            held = held.slice(cut);
          }
        }
      });
      p.on("error", () => out.close());
      p.on("close", () => {
        signal.removeEventListener("abort", stop);
        if (held) out.enqueue(held.replace(EMAIL, "…"));
        out.close();
      });
    },
    cancel: stop,
  });
};
