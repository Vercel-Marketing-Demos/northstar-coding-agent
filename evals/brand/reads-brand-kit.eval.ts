import { defineEval } from "eve/evals";
import { includes, satisfies } from "eve/evals/expect";

import { readBrandKit } from "../lib/changes";
import { judge } from "../lib/judge";

const isTrue = (value: boolean) => value;

// The brand kit is mounted from the Drive, and the agent answers from it, not from memory.
export default defineEval({
  description: "Answers a brand question from the mounted brand kit",
  tags: ["brand", "fast"],
  async test(t) {
    const turn = await t.send("Which accent colors does our brand kit approve for winter, and what is each one for?");
    t.succeeded();
    t.check(readBrandKit(turn.toolCalls), satisfies(isTrue, "read the brand kit under /brand")).label("reads-brand-kit");
    t.check(turn.reply, includes(/berry/i));
    t.check(turn.reply, includes(/candlelight/i));
    t.score(judge("The answer names each approved winter accent with what it's for, and doesn't invent colors.", turn.reply ?? "")).label("accurate-answer");
  },
});
