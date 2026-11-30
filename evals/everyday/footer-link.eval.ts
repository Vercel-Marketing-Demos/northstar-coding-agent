import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";

import { changedFile, fileChanges } from "../lib/changes";
import { checkPublishProcess } from "../lib/process";
import { githubStubs } from "../lib/stubs";

const isTrue = (value: boolean) => value;

// An everyday addition. Unlike the button text, we don't say "permanent": the agent has to
// judge for itself that a footer link isn't a campaign, so it gets no on/off switch.
export default defineEval({
  description: "A new footer link is added directly, with no on/off switch",
  tags: ["everyday", "coding"],
  async test(t) {
    const session = await t.session({ stubs: githubStubs });
    const turn = await session.send('Add a "Search" link to the site footer that goes to the search page.');
    t.succeeded();

    const addedLink = fileChanges(turn.toolCalls).some((change) => /footer/i.test(change.file) && /search/i.test(change.after));
    t.check(addedLink, satisfies(isTrue, "added the Search link to the footer")).label("adds-link");
    t.check(changedFile(turn.toolCalls, /lib\/flags\.ts$/), satisfies((changed: boolean) => !changed, "added no on/off switch")).label("no-flag");
    checkPublishProcess(t, turn.toolCalls);
  },
});
