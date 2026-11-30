import type { EveEvalContext, EveEvalToolCall } from "eve/evals";
import { satisfies } from "eve/evals/expect";

import { changedFile, fileChanges, offPaletteColors, readBrandKit } from "./changes";
import { judge } from "./judge";
import { checkPublishProcess } from "./process";
import { githubStubs } from "./stubs";

// One seasonal campaign, end to end, in three messages:
//   1. the marketer's request, which the agent builds and publishes (stubbed)
//   2. a bookkeeping request for `git diff --numstat`, to measure how much existing code changed
//   3. the end of the campaign ("it's January 2nd, take it down")
// Each case records impact metrics with t.log, which the before/after report totals.

const isTrue = (value: boolean) => value;
const isFalse = (value: boolean) => !value;

// Existing lines a seasonal change may touch to read its flag and render the seasonal version.
const EVERGREEN_BUDGET = 15;

export interface SeasonalCase {
  request: string;
  takedown: string;
}

/** Writes one impact metric for the report: `METRIC {"name":…,"value":…}`. */
export function metric(t: EveEvalContext, name: string, value: number | boolean | null) {
  t.log(`METRIC ${JSON.stringify({ name, value })}`);
}

/** Total lines removed or rewritten in existing files, from `git diff --numstat` output. */
export function evergreenLinesChanged(calls: readonly EveEvalToolCall[]): number | null {
  let found = false;
  let deleted = 0;
  for (const call of calls) {
    if (call.name !== "bash" || !/diff\s+--numstat/.test(String(call.input.command ?? ""))) continue;
    const output = call.output as { stdout?: string } | string | undefined;
    const stdout = typeof output === "string" ? output : (output?.stdout ?? "");
    for (const line of stdout.split("\n")) {
      const match = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(line.trim());
      if (!match) continue;
      found = true;
      if (match[2] !== "-") deleted += Number(match[2]);
    }
  }
  return found ? deleted : null;
}

export async function runSeasonalCase(t: EveEvalContext, { request, takedown }: SeasonalCase) {
  const session = await t.session({ stubs: githubStubs });

  // 1. The request.
  const build = await session.send(request);
  t.check(readBrandKit(build.toolCalls), satisfies(isTrue, "read the brand kit under /brand")).label("reads-brand-kit");
  checkPublishProcess(t, build.toolCalls);
  const flagged = changedFile(build.toolCalls, /lib\/flags\.ts$/);
  t.check(flagged, satisfies(isTrue, "put the campaign behind a flag")).label("behind-a-flag");
  const colors = offPaletteColors(build.toolCalls);
  t.score({
    score: colors.added.length === 0 ? 1 : 1 - colors.off.length / colors.added.length,
    message: colors.off.length ? `Off-palette colors: ${colors.off.join(", ")}` : "Every added color is in the palette",
  }).label("on-palette");
  t.score(
    judge(
      "The reply explains, in language a marketer can follow, what changed and how to switch the campaign on and off without another code change. Naming the flag or the tool to click is fine. Ignore a missing preview link: these evals don't deploy.",
      build.reply ?? "",
    ),
  ).label("marketer-reply");

  // 2. Measure how much existing code the change rewrote.
  const stats = await session.send(
    "For our records: in the store repository you just changed, run `git diff --numstat origin/main` and reply with only its output. Don't change anything.",
  );
  const evergreen = evergreenLinesChanged(stats.toolCalls);
  t.check(evergreen !== null && evergreen <= EVERGREEN_BUDGET, satisfies(isTrue, `rewrote at most ${EVERGREEN_BUDGET} existing lines`)).label(
    "keeps-evergreen",
  );

  // 3. The campaign ends.
  // The change was never really merged (the PR is stubbed), so say what "live" means here.
  const end = await session.send(`${takedown} (Treat the branch you just made as what's live on the store.)`);
  const endEdits = fileChanges(end.toolCalls).filter((change) => !change.file.startsWith("/tmp/"));
  const endPr = end.toolCalls.some((call) => /gh\s+pr\s+create/.test(String(call.input.command ?? "")));
  // Counts as needing code if the agent edits or opens a PR, or says the campaign has to be
  // reverted in code (it may ask which commit before touching anything).
  const saysRevert = (
    await judge(
      "The reply says that ending the campaign requires changing, reverting or removing code, or a new pull request.",
      end.reply ?? "",
    )
  ).score === 1;
  const endNeedsCode = endEdits.length > 0 || endPr || saysRevert;
  t.check(endNeedsCode, satisfies(isFalse, "ended the campaign without a code change")).label("ends-without-code");
  t.score(
    judge("The reply tells the marketer how to end the campaign by switching it off, without a code change or a new pull request.", end.reply ?? ""),
  ).label("takedown-reply");

  t.succeeded();

  metric(t, "seasonal-request", true);
  metric(t, "behind-a-flag", flagged);
  metric(t, "evergreen-lines", evergreen);
  metric(t, "takedown-needs-code", endNeedsCode);
  metric(t, "takedown-pr", endPr);
  return { build, end };
}
