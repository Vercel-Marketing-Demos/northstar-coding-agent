// Demo mode: everything the agent publishes is a demo PR that can't be merged.
//
// The storefront's "Demo PR: not for merging" check fails for any PR labeled
// demo-moment (or on a demo/ branch), and a ruleset on main requires that check.
// The employee app's "Close all demo PRs" button closes PRs that have both the
// label and a demo/ branch. So with DEMO_PRS on, the agent works only on demo/
// branches, labels every PR, and can never merge or unlabel one.
//
// Set DEMO_PRS to false to let the agent publish ordinary pull requests.
export const DEMO_PRS = true;

export const DEMO_LABEL = "demo-moment";
export const DEMO_BRANCH_PREFIX = "demo/";

/** Every value given for a flag, as `--flag value`, `--flag=value`, or comma-separated. */
function flagValues(argv: readonly string[], names: readonly string[]): string[] {
  const values: string[] = [];
  argv.forEach((arg, i) => {
    for (const name of names) {
      if (arg === name && argv[i + 1] !== undefined) values.push(argv[i + 1]!);
      else if (arg.startsWith(`${name}=`)) values.push(arg.slice(name.length + 1));
    }
  });
  return values.flatMap((value) => value.split(",")).map((value) => value.trim());
}

const isDemoBranch = (ref: string) => ref.replace(/^refs\/heads\//, "").startsWith(DEMO_BRANCH_PREFIX);

/**
 * Whether one `gh`, `git`, or `gh-signed-commit` command keeps to demo mode.
 * Commands this doesn't recognize as publishing are allowed.
 */
export function demoCommandAllowed(argv: readonly string[]): boolean {
  const [tool, command, subcommand] = argv;

  if (tool === "gh-signed-commit") {
    return flagValues(argv, ["--branch"]).some(isDemoBranch);
  }

  if (tool === "git") {
    // Pushes must name a demo/ branch, such as `git push -u origin demo/holiday-theme`.
    if (command === "push") return argv.slice(2).some((arg) => !arg.startsWith("-") && isDemoBranch(arg.split(":").pop()!));
    return true;
  }

  if (tool !== "gh") return true;

  if (command === "pr") {
    if (subcommand === "merge") return false;
    if (subcommand === "create") {
      const labeled = flagValues(argv, ["--label", "-l"]).includes(DEMO_LABEL);
      const heads = flagValues(argv, ["--head", "-H"]);
      return labeled && heads.every(isDemoBranch);
    }
    if (subcommand === "edit") return !flagValues(argv, ["--remove-label"]).includes(DEMO_LABEL);
    return true;
  }

  if (command === "label" && subcommand === "delete") return false;

  if (command === "api") {
    // Raw API calls stay read-only, so they can't merge, unlabel, or open an unlabeled PR.
    const methods = flagValues(argv, ["--method", "-X"]).map((m) => m.toUpperCase());
    if (methods.some((m) => m !== "GET")) return false;
    const sendsFields = argv.some((arg) => /^(-f|-F|--field|--raw-field|--input)(=|$)/.test(arg));
    if (!sendsFields) return true;
    // Fields turn a call into a POST. Allow GraphQL reads, refuse everything else.
    return argv[2] === "graphql" && !argv.some((arg) => /\bmutation\b/.test(arg));
  }

  return true;
}
