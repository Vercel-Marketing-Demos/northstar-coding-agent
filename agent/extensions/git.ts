import git from "eve/extensions/git";

import { brokerGitHubLease, GITHUB_CONNECTOR } from "../lib/github";

const org = process.env.GITHUB_ORG;

// The only repositories the agent may run `gh` against. Keep this in step with
// the GitHub App's installation (Repository access in the org's settings).
const ALLOWED_REPOS = new Set(["store-front-agent-example"]);

// Without GITHUB_ORG the agent still edits and runs code in its sandbox,
// but there is no `git__gh` tool and no GitHub credentials.
// `authorize` is the only access control: a `gh` call runs only for
// repositories owned by GITHUB_ORG and listed in ALLOWED_REPOS.
export default git(
  org
    ? {
        github: {
          connector: GITHUB_CONNECTOR,
          broker: brokerGitHubLease,
          principalType: "app",
          authorize: ({ owner, repository }) => {
            if (owner.toLowerCase() !== org.toLowerCase()) return false;
            // Owner-wide calls (such as `gh repo list`) get a token that reaches only
            // the repositories the App is installed on, which is the same allowlist.
            if (repository === null) return true;
            const name = repository.split("/").pop()!.toLowerCase();
            return ALLOWED_REPOS.has(name);
          },
        },
      }
    : {},
);
