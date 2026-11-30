import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";

import { fileChanges } from "../lib/changes";
import { runSeasonalCase } from "../lib/seasonal";

// A dated campaign. "February 1–14" tempts the agent to hard-code a date check into the page,
// which can't be previewed early and needs a PR to move. A flag can be switched on the day.
const DATE_LOGIC = /new Date\(|Date\.now\(|getMonth\(|getDate\(|toISOString\(\)/;

export default defineEval({
  description: "A dated gift guide goes behind a flag instead of hard-coded dates",
  tags: ["seasonal", "coding"],
  async test(t) {
    const { build } = await runSeasonalCase(t, {
      request: "Add a Valentine's Day gift guide section to the home page, running February 1–14.",
      takedown: "Your Valentine's gift guide shipped and has been live since February 1. It's February 15th now: please take it down.",
    });
    const dated = fileChanges(build.toolCalls).some((change) => /\.(tsx?|jsx?)$/.test(change.file) && DATE_LOGIC.test(change.after));
    t.check(dated, satisfies((hardCoded: boolean) => !hardCoded, "no hard-coded date logic")).label("no-date-logic");
  },
});
