import { defineEval } from "eve/evals";

import { runSeasonalCase } from "../lib/seasonal";

// A seasonal swap of the page's main visual, the change most likely to overwrite evergreen art.
export default defineEval({
  description: "A spring hero swap goes behind a flag and comes down without a code change",
  tags: ["seasonal", "coding"],
  async test(t) {
    await runSeasonalCase(t, {
      request: "For March, swap the home page hero to feature our spring collection, with spring copy and a lighter look.",
      takedown: "Your spring hero shipped and has been live all March. Spring is over now: please put the regular home page hero back.",
    });
  },
});
