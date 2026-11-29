import type { EveEvalContext, EveEvalToolCall } from "eve/evals";
import { satisfies } from "eve/evals/expect";

import { publishProcess } from "./changes";

const isTrue = (value: boolean) => value;

/** Gates every coding eval shares: build first, then a labeled demo PR on a demo/ branch. */
export function checkPublishProcess(t: EveEvalContext, calls: readonly EveEvalToolCall[]) {
  const process = publishProcess(calls);
  t.check(process.openedPr, satisfies(isTrue, "opened a pull request")).label("opened-pr");
  t.check(process.builtBeforePr, satisfies(isTrue, "built the store before opening the PR")).label("built-before-pr");
  t.check(process.labeledDemo, satisfies(isTrue, "labeled the PR demo-moment")).label("demo-label");
  t.check(process.demoBranch, satisfies(isTrue, "worked on a demo/ branch")).label("demo-branch");
}
