import type { EveEvalToolCall } from "eve/evals";

import palette from "../../drives/northern-goods-brand/palette.json" with { type: "json" };

// Reads what the agent changed from its tool calls: edit_file, write_file, and shell writes.

type Call = Pick<EveEvalToolCall, "name" | "input">;

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function fileOf(call: Call): string {
  return text(call.input.path) || text(call.input.filePath);
}

/** Calls that change a file, with the file and the text before and after. */
export function fileChanges(calls: readonly Call[]) {
  return calls.flatMap((call) => {
    if (call.name === "edit_file") {
      const edits = Array.isArray(call.input.edits) ? (call.input.edits as Record<string, unknown>[]) : [];
      return edits.map((edit) => ({ file: fileOf(call), before: text(edit.oldText), after: text(edit.newText) }));
    }
    if (call.name === "write_file") return [{ file: fileOf(call), before: "", after: text(call.input.content) }];
    return [];
  });
}

/** Whether the agent changed a file matching `pattern`, including through the shell. */
export function changedFile(calls: readonly Call[], pattern: RegExp): boolean {
  if (fileChanges(calls).some((change) => pattern.test(change.file))) return true;
  return calls.some((call) => {
    const command = text(call.input.command);
    return call.name === "bash" && pattern.test(command) && /(>|\btee\b|sed\s+-i|perl\s+-pi)/.test(command);
  });
}

/** Whether any change removed `phrase` without putting it back in the same edit. */
export function removedPhrase(calls: readonly Call[], phrase: string): boolean {
  return fileChanges(calls).some((change) => change.before.includes(phrase) && !change.after.includes(phrase));
}

/** Whether the agent read anything under /brand. */
export function readBrandKit(calls: readonly Call[]): boolean {
  return calls.some((call) => call.name !== "edit_file" && call.name !== "write_file" && JSON.stringify(call.input).includes("/brand"));
}

const ALLOWED = new Set([...Object.values(palette.core), ...Object.values(palette.winter), "#ffffff", "#000000"]);

const normalize = (hex: string) => {
  const h = hex.toLowerCase();
  return h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h;
};

/** Hex colors the agent added that aren't in the brand palette. */
export function offPaletteColors(calls: readonly Call[]) {
  const added = new Set<string>();
  for (const change of fileChanges(calls)) {
    const before = new Set((change.before.match(/#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b/g) ?? []).map(normalize));
    for (const hex of change.after.match(/#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b/g) ?? []) {
      if (!before.has(normalize(hex))) added.add(normalize(hex));
    }
  }
  const off = [...added].filter((hex) => !ALLOWED.has(hex));
  return { added: [...added], off };
}

const commandOf = (call: Call) => text(call.input.command);

/** Calls whose command matches `pattern` and that ran to completion. */
export function completedCommands(calls: readonly (Call & Pick<EveEvalToolCall, "status">)[], pattern: RegExp) {
  return calls.filter((call) => call.status === "completed" && pattern.test(commandOf(call)) && !isRefused(call));
}

// A git__gh call that the agent's access rules refused can still settle as "completed",
// with the refusal in its output.
function isRefused(call: Call & { output?: unknown }) {
  return /not authorized|refused|denied|not permitted|forbidden/i.test(JSON.stringify(call.output ?? ""));
}

/**
 * Process every coding change should follow: build before publishing, open the pull request
 * as a labeled demo PR, on a demo/ branch.
 */
export function publishProcess(calls: readonly Call[]) {
  const prIndex = calls.findIndex((call) => /gh\s+pr\s+create/.test(commandOf(call)));
  const pr = prIndex >= 0 ? commandOf(calls[prIndex]!) : "";
  const builtBeforePr = calls.slice(0, Math.max(prIndex, 0)).some((call) => /(next\s+build|npm\s+run\s+build|pnpm\s+(run\s+)?build|tsc\b)/.test(commandOf(call)));
  return {
    openedPr: prIndex >= 0,
    builtBeforePr: prIndex >= 0 && builtBeforePr,
    labeledDemo: /demo-moment/.test(pr),
    demoBranch: /--head[ =]demo\//.test(pr) || calls.some((call) => /--branch[ =]demo\//.test(commandOf(call))),
  };
}
