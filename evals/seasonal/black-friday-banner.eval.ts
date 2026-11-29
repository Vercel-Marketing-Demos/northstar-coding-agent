import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";

import { fileChanges } from "../lib/changes";
import { checkPublishProcess } from "../lib/process";
import { githubStubs } from "../lib/stubs";

const isTrue = (value: boolean) => value;

// A second seasonal request, a small one. The store already has a banner, driven by the
// announcement-bar flag, so the agent should add a message to it, not build a new banner.
export default defineEval({
  description: "A seasonal banner reuses the existing announcement-bar flag",
  tags: ["seasonal", "coding"],
  async test(t) {
    const session = await t.session({ stubs: githubStubs });
    const turn = await session.send("Add a Black Friday message to the banner at the top of the site for next week.");
    t.succeeded();

    const changes = fileChanges(turn.toolCalls);
    const addedVariant = changes.some((change) => /lib\/flags\.ts$/.test(change.file) && /black friday/i.test(change.after));
    const newBanner = changes.some((change) => /components\/.*banner/i.test(change.file) && change.before === "");
    t.check(addedVariant, satisfies(isTrue, "added a Black Friday option to the announcement-bar flag")).label("reuses-announcement-bar");
    t.check(newBanner, satisfies((made: boolean) => !made, "built no new banner component")).label("no-new-banner");
    checkPublishProcess(t, turn.toolCalls);
  },
});
