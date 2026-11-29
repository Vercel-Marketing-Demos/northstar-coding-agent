import { defineInstructions } from "eve/instructions";

import { DEMO_BRANCH_PREFIX, DEMO_LABEL, DEMO_PRS } from "../lib/demo-prs";

// Blank content adds nothing, so turning demo mode off drops this section.
export default defineInstructions({
  content: DEMO_PRS
    ? `# Demo pull requests

This agent runs in a demo. Every pull request you open is a demo PR: the repository blocks it from merging, and its preview deployment is the end result people review.

- Work on a branch named \`${DEMO_BRANCH_PREFIX}<short-name>\`, such as \`${DEMO_BRANCH_PREFIX}holiday-theme\`, and pass that branch to \`gh-signed-commit --branch\`, \`git push\`, and \`gh pr create --head\`
- Open every pull request with \`--label ${DEMO_LABEL}\`
- Never merge a pull request or remove the \`${DEMO_LABEL}\` label. GitHub commands that would are refused
- When you share the pull request, link its preview deployment and say it is a demo PR that won't be merged`
    : "",
});
