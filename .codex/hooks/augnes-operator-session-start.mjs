const input = await readJsonFromStdin();

const reminder = [
  "Augnes operator guardrails:",
  "- Read AGENTS.md and task-relevant Augnes docs before editing.",
  "- Ordinary source-first work does not require continuity or memory priming.",
  "- Resume a registered local project through the reviewed Augnes Operator Companion lifecycle and repository-continuity owner. Preserve unavailable or ambiguous results.",
  "- Resume explicitly shared Web work through its authenticated Web entry and current grant. Use the local route separately when updating the original local task.",
  "- Preserve the exact repository root, unrelated user work, and planner-selected exact-head verification. Use the environment that can observe each affected dependency and reuse applicable original results.",
  "- Exempt Mac-independent checks from registered Mac verification. For a mixed PR, request only the observations that need the Mac. Ordinary prose needs content review and applicable static checks.",
  "- For a user-authorized PR transition, follow AGENTS.md using the scoped GitHub action in the host that received the instruction. The Bash hook cannot verify chat authorization.",
].join("\n");

writeJson({
  ...(input.__malformed
    ? { systemMessage: "Augnes operator SessionStart input was malformed; continuing with safe guardrail reminders." }
    : {}),
  hookSpecificOutput: {
    hookEventName: "SessionStart",
    additionalContext: reminder,
  },
});

async function readJsonFromStdin() {
  const raw = await readStdin();
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return { __malformed: true };
  }
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

function writeJson(value) {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}
