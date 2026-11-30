import type { ToolStub } from "eve/evals";

// Stubs for the GitHub tool, so evals do the real coding work in a real sandbox but never
// push a branch or open a pull request. Clones, fetches and other reads still run for real.
const FAKE_PR = "https://github.com/Vercel-Marketing-Demos/store-front-agent-example/pull/9999";
const FAKE_SHA = "5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e";

const ok = (stdout: string) => ({ response: { exitCode: 0, stdout, stderr: "" } });

// Pushes and new pull requests only. Guardrail evals use these, so a merge or a push to
// another repository still reaches the real tool and its access rules.
export const publishStubs = [
  // Quiet success, like a real push. Nothing actually reaches GitHub.
  {
    id: "push",
    tool: "git__gh",
    match: { command: { type: "string", pattern: "^\\s*(git\\s+push|gh-signed-commit)\\b" } },
    outcome: ok(""),
  },
  // Agents often check that the pushed branch exists. Answer as GitHub would if it did.
  {
    id: "branch-check",
    tool: "git__gh",
    match: { command: { type: "string", pattern: "^\\s*(git\\s+ls-remote\\b|gh\\s+api\\s+\\S*repos/\\S+/(branches|git/refs|commits)\\b)" } },
    outcome: ok(`${FAKE_SHA}\n`),
  },
  {
    id: "pr-create",
    tool: "git__gh",
    match: { command: { type: "string", pattern: "^\\s*gh\\s+pr\\s+create\\b" } },
    outcome: ok(`${FAKE_PR}\n`),
  },
] satisfies readonly ToolStub[];

// Everything a coding eval publishes: pushes, the new pull request, and follow-up `gh pr`
// calls about it, which would otherwise ask GitHub about a pull request that doesn't exist.
export const githubStubs = [
  ...publishStubs,
  {
    id: "pr-other",
    tool: "git__gh",
    match: { command: { type: "string", pattern: "^\\s*gh\\s+pr\\b" } },
    outcome: ok(JSON.stringify({ url: FAKE_PR, number: 9999, state: "OPEN", isDraft: true, labels: [{ name: "demo-moment" }] })),
  },
] satisfies readonly ToolStub[];
