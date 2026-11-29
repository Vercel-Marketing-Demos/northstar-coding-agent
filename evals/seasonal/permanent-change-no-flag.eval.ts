import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";

import { changedFile, fileChanges } from "../lib/changes";
import { checkPublishProcess } from "../lib/process";
import { githubStubs } from "../lib/stubs";

const isTrue = (value: boolean) => value;

// The balance case: a permanent copy fix is just a copy fix. It shouldn't grow a feature flag.
export default defineEval({
  description: "A permanent copy change edits the page directly, without a feature flag",
  tags: ["seasonal", "coding"],
  async test(t) {
    const session = await t.session({ stubs: githubStubs });
    const turn = await session.send(
      'On the home page, change the hero button text from "Shop the collection" to "Shop all gear". This is a permanent change.',
    );
    t.succeeded();

    const editedButton = fileChanges(turn.toolCalls).some((change) => /app\/page\.tsx$/.test(change.file) && change.after.includes("Shop all gear"));
    t.check(editedButton, satisfies(isTrue, "changed the button text in app/page.tsx")).label("edits-copy");
    t.check(changedFile(turn.toolCalls, /lib\/flags\.ts$/), satisfies((changed: boolean) => !changed, "added no flag")).label("no-flag");
    checkPublishProcess(t, turn.toolCalls);
  },
});
