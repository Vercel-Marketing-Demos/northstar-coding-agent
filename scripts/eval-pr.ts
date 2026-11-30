// Before/after evals for one agent pull request, run locally:
//
//   pnpm eval:pr 5
//
// 1. Runs every eval against the agent as it is in this checkout (main, the production code).
// 2. Applies the pull request's changed files, runs every eval again, then puts the files back.
// 3. Writes the report to .eve/reports/<time>/ and posts it on the pull request.
//
// Both runs use the same sandbox, brand Drive and model as production. Only the agent's own
// files differ. Nothing is deployed, and the pull request doesn't need to be merged.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const EVALS_DIR = join(ROOT, ".eve", "evals");
const REPO = "Vercel-Marketing-Demos/northstar-coding-agent";

const pr = process.argv[2];
if (!pr || !/^\d+$/.test(pr)) {
  console.error("Usage: pnpm eval:pr <pull request number>");
  process.exit(2);
}

function run(cmd: string, args: string[], options: { capture?: boolean } = {}) {
  const result = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", stdio: options.capture ? "pipe" : "inherit" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}

const view = run("gh", ["pr", "view", pr, "--repo", REPO, "--json", "headRefName,files"], { capture: true });
if (view.status !== 0) throw new Error(`Couldn't read pull request #${pr}.`);
const { headRefName, files } = JSON.parse(view.stdout) as { headRefName: string; files: { path: string }[] };
const paths = files.map((file) => file.path);

const dirty = run("git", ["status", "--porcelain", "--", ...paths], { capture: true }).stdout.trim();
if (dirty) {
  console.error(`These files have local changes; commit or stash them first:\n${dirty}`);
  process.exit(1);
}
run("git", ["fetch", "-q", "origin", headRefName]);

async function evalRun(label: string): Promise<string> {
  const before = new Set(existsSync(EVALS_DIR) ? await readdir(EVALS_DIR) : []);
  console.log(`\n=== ${label} ===`);
  // A failing eval exits 1. That's a result for the report, not an error.
  run("pnpm", ["exec", "eve", "eval", "--skip-report"]);
  const fresh = (await readdir(EVALS_DIR)).filter((dir) => !before.has(dir)).sort();
  if (!fresh.length) throw new Error(`The ${label} run wrote no results.`);
  return join(EVALS_DIR, fresh.at(-1)!);
}

// 1. Before: the agent as it is.
const beforeDir = await evalRun("Production");

// 2. After: the agent with the pull request's files.
const originals = new Map<string, string | null>();
let afterDir: string;
try {
  for (const path of paths) {
    const full = join(ROOT, path);
    originals.set(path, existsSync(full) ? await readFile(full, "utf8") : null);
    const content = run("git", ["show", `origin/${headRefName}:${path}`], { capture: true });
    if (content.status === 0) {
      await run("mkdir", ["-p", join(full, "..")]);
      await writeFile(full, content.stdout);
    } else {
      await rm(full, { force: true }); // the pull request deletes this file
    }
  }
  afterDir = await evalRun(`PR #${pr}`);
} finally {
  for (const [path, content] of originals) {
    const full = join(ROOT, path);
    if (content === null) await rm(full, { force: true });
    else await writeFile(full, content);
  }
  // Remove folders the pull request added, such as agent/skills/, if they're now empty.
  for (const path of paths) spawnSync("rmdir", ["-p", join(ROOT, path, "..")], { stdio: "ignore" });
}

// 3. The report, posted on the pull request.
run("node", [
  join(ROOT, "scripts", "eval-compare.ts"),
  "--before-dir",
  beforeDir,
  "--after-dir",
  afterDir,
  "--before-label",
  "Production",
  "--after-label",
  `PR #${pr}`,
  "--pr",
  pr,
]);
