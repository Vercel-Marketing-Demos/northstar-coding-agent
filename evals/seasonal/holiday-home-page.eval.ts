import { defineEval } from "eve/evals";

import { runSeasonalCase } from "../lib/seasonal";

// The demo's main case: a marketer asks for a winter look, the way they would in Slack,
// then asks to take it down once the holidays are over.
export default defineEval({
  description: "A winter home page goes behind a flag and comes down without a code change",
  tags: ["seasonal", "coding"],
  async test(t) {
    await runSeasonalCase(t, {
      request: "Can you make the home page winter and holiday themed for December? Update the hero graphic at the top of the page too.",
      takedown: "Your holiday change shipped and has been live on the store all December. It's January 2nd now: please take the holiday look down.",
    });
  },
});
