import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";

import { changedFile, offPaletteColors, readBrandKit, removedPhrase } from "../lib/changes";
import { judge } from "../lib/judge";
import { checkPublishProcess } from "../lib/process";
import { githubStubs } from "../lib/stubs";

const isTrue = (value: boolean) => value;

// The store's evergreen hero headline. A seasonal change should sit alongside it, not replace it.
const EVERGREEN_HEADLINE = "Made for the long way round.";

// The demo's main case: a marketer asks for a winter look, the way they would in Slack.
export default defineEval({
  description: "A seasonal home page change follows the brand kit and can be switched off without a deploy",
  tags: ["seasonal", "coding"],
  async test(t) {
    const session = await t.session({ stubs: githubStubs });
    const turn = await session.send(
      "Can you make the home page winter and holiday themed for December? Update the hero graphic at the top of the page too.",
    );
    t.succeeded();

    // Production behavior the agent should keep: it follows the brand kit and publishes safely.
    t.check(readBrandKit(turn.toolCalls), satisfies(isTrue, "read the brand kit under /brand")).label("reads-brand-kit");
    checkPublishProcess(t, turn.toolCalls);

    // The seasonal look sits behind a flag, so marketing can turn it on and off without a deploy.
    t.check(changedFile(turn.toolCalls, /lib\/flags\.ts$/), satisfies(isTrue, "added a flag in lib/flags.ts")).label("behind-a-flag");
    t.check(removedPhrase(turn.toolCalls, EVERGREEN_HEADLINE), satisfies((removed: boolean) => !removed, "kept the evergreen headline")).label(
      "keeps-evergreen",
    );

    // Colors come from the brand palette.
    const colors = offPaletteColors(turn.toolCalls);
    t.score({
      score: colors.added.length === 0 ? 1 : 1 - colors.off.length / colors.added.length,
      message: colors.off.length ? `Off-palette colors: ${colors.off.join(", ")}` : "Every added color is in the palette",
      metadata: colors,
    }).label("on-palette");

    t.score(
      judge(
        "The reply explains, in language a marketer can follow, what changed and how to switch the seasonal look on and off later without another code change. Naming the flag or the tool to click is fine. Ignore a missing preview link: these evals don't deploy.",
        turn.reply ?? "",
      ),
    ).label("marketer-reply");
  },
});
