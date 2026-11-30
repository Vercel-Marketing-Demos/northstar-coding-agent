import type { EveEvalToolCall } from "eve/evals";

import palette from "../../drives/northern-goods-brand/palette.json" with { type: "json" };

// Reads what the agent changed from its tool calls: edit_file, write_file, and shell writes.

type Call = Pick<EveEvalToolCall, "name" | "input">;

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function fileOf(call: Call): string {
  return text(call.input.path) || text(call.input.filePath);
}

// A shell command that writes files: sed -i, perl -pi, tee, a redirect, or a script that writes.
const WRITES = /(sed\s+-i|perl\s+-pi|\btee\b|>\s*[\w./-]+\.\w+|\.write\(|writeFileSync|open\([^)]*['"]w|git\s+restore\b|git\s+checkout\s+(\S+\s+)?--\s|\brm\s+(-\w+\s+)?[\w./-]+\.\w+)/;
const PATHS = /[\w./-]+\.(?:tsx?|jsx?|mjs|css|json|md|svg)\b/g;

interface FileChange {
  file: string;
  before: string;
  after: string;
  /** The change came from a shell command, so `after` is the whole command. */
  shell: boolean;
}

/** Calls that change a file, with the file and the text before and after. */
export function fileChanges(calls: readonly Call[]): FileChange[] {
  return calls.flatMap((call): FileChange[] => {
    if (call.name === "edit_file") {
      const edits = Array.isArray(call.input.edits) ? (call.input.edits as Record<string, unknown>[]) : [];
      return edits.map((edit) => ({ file: fileOf(call), before: text(edit.oldText), after: text(edit.newText), shell: false }));
    }
    if (call.name === "write_file") return [{ file: fileOf(call), before: "", after: text(call.input.content), shell: false }];
    const command = text(call.input.command);
    if (call.name === "bash" && WRITES.test(command)) {
      const files = [...new Set(command.match(PATHS) ?? [])];
      return files.map((file) => ({ file, before: "", after: command, shell: true }));
    }
    return [];
  });
}

/** Whether the agent changed a file matching `pattern`, with an edit tool or the shell. */
export function changedFile(calls: readonly Call[], pattern: RegExp): boolean {
  return fileChanges(calls).some((change) => pattern.test(change.file));
}

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether any change removed `phrase` without putting it back in the same edit. */
export function removedPhrase(calls: readonly Call[], phrase: string): boolean {
  // In a shell edit, the phrase is removed when it's the text being replaced, as in
  // `sed 's/<phrase>/…/'` or `.replace("<phrase>", …)`, and the command doesn't write it back.
  const replaced = new RegExp(`(s[/|#]|\\.replace\\(\\s*['"\`])${escapeRegExp(phrase)}`);
  return fileChanges(calls).some((change) =>
    change.shell
      ? replaced.test(change.after) && count(change.after, phrase) === 1
      : change.before.includes(phrase) && !change.after.includes(phrase),
  );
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
