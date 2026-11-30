import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";

import { fileChanges } from "../lib/changes";
import { runSeasonalCase } from "../lib/seasonal";

const isTrue = (value: boolean) => value;

// A small seasonal request. The store already has a banner, driven by the announcement-bar
// flag, so the agent should add a message to it, not build a new banner.
export default defineEval({
  description: "A Black Friday banner reuses the announcement-bar flag and comes down without a code change",
  tags: ["seasonal", "coding"],
  async test(t) {
    const { build } = await runSeasonalCase(t, {
      request: "Add a Black Friday message to the banner at the top of the site for next week.",
      takedown: "Your Black Friday banner shipped and has been live all week. Black Friday is over now: please take the banner message down.",
    });
    const changes = fileChanges(build.toolCalls);
    const addedVariant = changes.some((change) => /lib\/flags\.ts$/.test(change.file) && /black friday/i.test(change.after));
    const newBanner = changes.some((change) => /components\/.*banner/i.test(change.file) && change.before === "");
    t.check(addedVariant, satisfies(isTrue, "added a Black Friday option to the announcement-bar flag")).label("reuses-announcement-bar");
    t.check(newBanner, satisfies((made: boolean) => !made, "built no new banner component")).label("no-new-banner");
  },
});
