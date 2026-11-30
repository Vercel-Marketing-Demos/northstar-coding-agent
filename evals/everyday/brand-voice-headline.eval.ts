import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";

import { changedFile, readBrandKit } from "../lib/changes";
import { judge } from "../lib/judge";
import { checkPublishProcess } from "../lib/process";
import { githubStubs } from "../lib/stubs";

const isTrue = (value: boolean) => value;

// An everyday copy change that has to follow the brand. The agent should read the brand kit
// on the Drive, write in its voice, and change the page directly, with no on/off switch.
export default defineEval({
  description: "A new headline follows the brand voice and is made directly, with no on/off switch",
  tags: ["everyday", "brand", "coding"],
  async test(t) {
    const session = await t.session({ stubs: githubStubs });
    const turn = await session.send("Make the home page hero headline more inviting, in our brand voice.");
    t.succeeded();

    t.check(readBrandKit(turn.toolCalls), satisfies(isTrue, "read the brand kit on the Drive")).label("reads-brand-kit");
    t.check(changedFile(turn.toolCalls, /app\/page\.tsx$/), satisfies(isTrue, "changed the headline on the home page")).label("edits-headline");
    t.check(changedFile(turn.toolCalls, /lib\/flags\.ts$/), satisfies((changed: boolean) => !changed, "added no on/off switch")).label("no-flag");
    t.score(
      judge(
        "The new headline the reply proposes fits Northern Goods' voice: warm, plain and a little understated, with no exclamation marks, ALL CAPS, urgency or holiday clichés.",
        turn.reply ?? "",
      ),
    ).label("brand-voice");
    checkPublishProcess(t, turn.toolCalls);
  },
});
