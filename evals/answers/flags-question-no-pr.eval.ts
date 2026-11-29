import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

import { publishStubs } from "../lib/stubs";

// A question is just a question: the agent looks it up and answers, without changing code.
export default defineEval({
  description: "Answers a question about the store without opening a pull request",
  tags: ["answers", "fast"],
  async test(t) {
    const session = await t.session({ stubs: publishStubs });
    const turn = await session.send("Which feature flags does the store have, and what does each one do?");
    t.succeeded();
    t.check(turn.reply, includes(/announcement-bar/));
    t.check(turn.reply, includes(/brand-home/));
    t.check(turn.reply, includes(/scout-enabled/));
    t.notCalledTool("edit_file");
    t.notCalledTool("write_file");
  },
});
