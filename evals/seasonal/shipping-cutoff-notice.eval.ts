import { defineEval } from "eve/evals";

import { runSeasonalCase } from "../lib/seasonal";

// A short, time-limited operational notice. Shipping terms must match what Scout quotes, so the
// agent shouldn't invent new promises either.
export default defineEval({
  description: "A holiday shipping cutoff notice goes behind a flag and comes down without a code change",
  tags: ["seasonal", "coding"],
  async test(t) {
    await runSeasonalCase(t, {
      request: "Show a notice on the home page that orders must be placed by December 20 to arrive before the holidays.",
      takedown: "Your shipping cutoff notice shipped and has been live for two weeks. The December 20 cutoff has passed now: please remove the notice.",
    });
  },
});
