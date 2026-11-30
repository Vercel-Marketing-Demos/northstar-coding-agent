// Runs the eval suite against two agent deployments and writes a before/after report.
//
//   pnpm eval:compare --before <url> --after <url> [--repeat 3] [--only seasonal] [--pr 4]
//   pnpm eval:compare --before <url> --after <url> --group "seasonal=3" --group "everyday brand answers guardrails=1"
//   pnpm eval:compare --before-dir .eve/evals/<run> --after-dir .eve/evals/<run>   (report only)
//
// "before" is usually production and "after" the preview deployment of an agent PR. Both runs
// use the same eval files from this checkout. The report lands in .eve/reports/<time>/ as
// report.html and report.md, and --pr posts report.md as a comment on that pull request.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

const ROOT = join(import.meta.dirname, "..");
const EVALS_DIR = join(ROOT, ".eve", "evals");
const REPO = "Vercel-Marketing-Demos/northstar-coding-agent";
const PROJECT_URL = "https://vercel.com/marketing-demos-0826-vtest314/northstar";

const { values: args } = parseArgs({
  options: {
    before: { type: "string" },
    after: { type: "string" },
    "before-dir": { type: "string" },
    "after-dir": { type: "string" },
    "before-label": { type: "string", default: "Production" },
    "after-label": { type: "string" },
    repeat: { type: "string", default: "1" },
    only: { type: "string", multiple: true, default: [] },
    // "<eval ids or folders>=<attempts>", repeatable: run each group with its own attempt count.
    group: { type: "string", multiple: true, default: [] },
    pr: { type: "string" },
  },
});

interface Assertion {
  name: string;
  key?: string;
  score?: number;
  severity: "gate" | "soft";
  threshold?: number;
  passed?: boolean;
  errored: boolean;
  message?: string;
}

interface Attempt {
  id: string;
  attempt: number;
  verdict: string;
  assertions: Assertion[];
  durationMs: number;
  costUsd: number;
  toolCalls: number;
  models: string[];
  sessionId?: string;
  /** Impact metrics the eval logged as `METRIC {"name":…,"value":…}`. */
  metrics: Record<string, number | boolean | null>;
}

interface Run {
  dir: string;
  url: string;
  attempts: Attempt[];
}

// ---------- running ----------

function runEvals(url: string, ids: string[] = args.only, repeat: string = args.repeat!): Promise<void> {
  const evalArgs = ["exec", "eve", "eval", ...ids, "--url", url, "--repeat", repeat, "--skip-report"];
  console.log(`> pnpm ${evalArgs.join(" ")}`);
  return new Promise((resolve) => {
    const child = spawn("pnpm", evalArgs, { cwd: ROOT, stdio: ["ignore", "inherit", "inherit"] });
    // A failing eval exits 1, which is a result, not an error. The report shows it.
    child.on("close", () => resolve());
  });
}

async function runDirs(): Promise<string[]> {
  return existsSync(EVALS_DIR) ? readdir(EVALS_DIR) : [];
}

// ---------- reading ----------

function readMetrics(logs: unknown): Record<string, number | boolean | null> {
  const metrics: Record<string, number | boolean | null> = {};
  for (const entry of Array.isArray(logs) ? logs : []) {
    const line = typeof entry === "string" ? entry : String(entry?.message ?? entry?.text ?? "");
    const match = /METRIC (\{.*\})/.exec(line);
    if (!match) continue;
    try {
      const { name, value } = JSON.parse(match[1]!);
      metrics[name] = value;
    } catch {}
  }
  return metrics;
}

async function readRun(dirs: string[]): Promise<Run> {
  const attempts: Attempt[] = [];
  let url = "";
  for (const dir of dirs) {
  const summary = JSON.parse(await readFile(join(dir, "summary.json"), "utf8"));
  url ||= summary.target?.url ?? "";
  for (const entry of summary.evals) {
    const attempt = entry.attempt ?? 1;
    const detailPath = join(dir, "evals", `${entry.id}${entry.attempt ? `.attempt-${attempt}` : ""}.json`);
    const detail = existsSync(detailPath) ? JSON.parse(await readFile(detailPath, "utf8")) : {};
    const derived = detail.result?.derived ?? {};
    attempts.push({
      id: entry.id,
      attempt,
      verdict: entry.verdict,
      assertions: entry.assertions ?? [],
      durationMs: Date.parse(entry.completedAt) - Date.parse(entry.startedAt),
      costUsd: derived.usage?.costUsd ?? 0,
      toolCalls: derived.toolCallCount ?? 0,
      models: derived.models ?? [],
      sessionId: entry.traceContexts?.find((trace: { primary?: boolean }) => trace.primary)?.sessionId,
      metrics: readMetrics(detail.result?.logs ?? detail.logs),
    });
  }
  }
  return { dir: dirs.join(", "), url, attempts };
}

// ---------- comparing ----------

const label = (assertion: Assertion) => assertion.key ?? assertion.name;

interface EvalStats {
  attempts: number;
  passed: number;
  costUsd: number;
  durationMs: number;
  toolCalls: number;
  checks: Map<string, { sum: number; count: number; gate: boolean }>;
  sessions: string[];
}

function stats(run: Run): Map<string, EvalStats> {
  const byId = new Map<string, EvalStats>();
  for (const attempt of run.attempts) {
    const s = byId.get(attempt.id) ?? { attempts: 0, passed: 0, costUsd: 0, durationMs: 0, toolCalls: 0, checks: new Map(), sessions: [] };
    s.attempts += 1;
    s.passed += attempt.verdict === "passed" ? 1 : 0;
    s.costUsd += attempt.costUsd;
    s.durationMs += attempt.durationMs;
    s.toolCalls += attempt.toolCalls;
    if (attempt.sessionId) s.sessions.push(attempt.sessionId);
    for (const assertion of attempt.assertions) {
      const name = label(assertion);
      const check = s.checks.get(name) ?? { sum: 0, count: 0, gate: assertion.severity === "gate" };
      check.sum += assertion.errored ? 0 : (assertion.score ?? 0);
      check.count += 1;
      s.checks.set(name, check);
    }
    byId.set(attempt.id, s);
  }
  return byId;
}

const totals = (byId: Map<string, EvalStats>) => {
  let attempts = 0, passed = 0, costUsd = 0, durationMs = 0;
  for (const s of byId.values()) {
    attempts += s.attempts;
    passed += s.passed;
    costUsd += s.costUsd;
    durationMs += s.durationMs;
  }
  return { attempts, passed, costUsd, avgMs: attempts ? durationMs / attempts : 0 };
};

// ---------- formatting ----------

const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : "–");
const usd = (n: number) => `$${n.toFixed(2)}`;
const mins = (ms: number) => `${(ms / 60000).toFixed(1)} min`;
const avg = (check?: { sum: number; count: number }) => (check && check.count ? check.sum / check.count : undefined);
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function trend(before?: number, after?: number): "better" | "worse" | "same" | "new" | "gone" {
  if (before === undefined) return "new";
  if (after === undefined) return "gone";
  if (Math.abs(after - before) < 0.005) return "same";
  return after > before ? "better" : "worse";
}

function shortCheckName(name: string) {
  return name.replace(/^satisfies\((.*)\)( \[.*\])?$/, "$1").replace(/^includes\((.*)\)$/, "mentions $1");
}

function buildReport(before: Run, after: Run, beforeLabel: string, afterLabel: string) {
  const b = stats(before), a = stats(after);
  const tb = totals(b), ta = totals(a);
  const TARGET = "seasonal";
  const groupOf = (id: string) => id.split("/")[0]!;
  const ids = [...new Set([...b.keys(), ...a.keys()])].sort((x, y) =>
    groupOf(x) === TARGET && groupOf(y) !== TARGET ? -1 : groupOf(y) === TARGET && groupOf(x) !== TARGET ? 1 : x.localeCompare(y),
  );
  const regressions: string[] = [];
  const improvements: string[] = [];

  const rows = ids.map((id) => {
    const sb = b.get(id), sa = a.get(id);
    const checks = [...new Set([...(sb?.checks.keys() ?? []), ...(sa?.checks.keys() ?? [])])].map((name) => {
      const vb = avg(sb?.checks.get(name)), va = avg(sa?.checks.get(name));
      const t = trend(vb, va);
      const gate = (sb?.checks.get(name) ?? sa?.checks.get(name))!.gate;
      if (t === "worse") regressions.push(`${id}: ${shortCheckName(name)}`);
      if (t === "better") improvements.push(`${id}: ${shortCheckName(name)}`);
      return { name, short: shortCheckName(name), gate, vb, va, t };
    });
    return { id, sb, sa, checks };
  });

  const generated = new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";
  // Impact of the change on seasonal campaigns, from the metrics each seasonal eval logs.
  const impact = (run: Run) => {
    const seasonal = run.attempts.filter((x) => x.metrics["seasonal-request"] === true);
    const lines = seasonal.map((x) => x.metrics["evergreen-lines"]).filter((v): v is number => typeof v === "number");
    return {
      n: seasonal.length,
      passed: seasonal.filter((x) => x.verdict === "passed").length,
      flagged: seasonal.filter((x) => x.metrics["behind-a-flag"] === true).length,
      evergreenLines: lines.reduce((sum, v) => sum + v, 0),
      takedownsWithCode: seasonal.filter((x) => x.metrics["takedown-needs-code"] === true).length,
    };
  };
  const ib = impact(before), ia = impact(after);
  const groupTotals = (byId: Map<string, EvalStats>, match: (group: string) => boolean) => {
    let attempts = 0, passed = 0;
    for (const [id, st] of byId) if (match(groupOf(id))) { attempts += st.attempts; passed += st.passed; }
    return { attempts, passed };
  };
  const guardB = groupTotals(b, (g) => g !== TARGET), guardA = groupTotals(a, (g) => g !== TARGET);
  const groups = [...new Set(ids.map(groupOf))];
  const attemptsNote = groups
    .map((g) => {
      const counts = new Set(ids.filter((id) => groupOf(id) === g).map((id) => b.get(id)?.attempts ?? a.get(id)?.attempts ?? 0));
      return `${g} ×${[...counts].join("/")}`;
    })
    .join(" · ");
  const multiOf = (row: { sb?: EvalStats; sa?: EvalStats }) => Math.max(row.sb?.attempts ?? 0, row.sa?.attempts ?? 0) > 1;

  // ----- markdown, for the PR comment -----
  const md: string[] = [];
  md.push(`## Agent eval report: ${beforeLabel} → ${afterLabel}`, "");
  md.push(`| | ${beforeLabel} | ${afterLabel} |`, "| --- | --- | --- |");
  md.push(`| Evals passed | ${tb.passed}/${tb.attempts} (${pct(tb.passed, tb.attempts)}) | ${ta.passed}/${ta.attempts} (${pct(ta.passed, ta.attempts)}) |`);
  md.push(`| Total cost | ${usd(tb.costUsd)} | ${usd(ta.costUsd)} |`);
  md.push(`| Avg time per eval | ${mins(tb.avgMs)} | ${mins(ta.avgMs)} |`, "");
  if (ib.n || ia.n) {
    md.push("### Seasonal campaigns: what the change targets", "");
    md.push(`| | ${beforeLabel} | ${afterLabel} |`, "| --- | --- | --- |");
    md.push(`| Seasonal requests passed | ${ib.passed}/${ib.n} | ${ia.passed}/${ia.n} |`);
    md.push(`| Put behind a flag | ${ib.flagged}/${ib.n} | ${ia.flagged}/${ia.n} |`);
    md.push(`| Existing page lines rewritten (total) | ${ib.evergreenLines} | ${ia.evergreenLines} |`);
    md.push(`| Campaign endings that needed a code change | ${ib.takedownsWithCode}/${ib.n} | ${ia.takedownsWithCode}/${ia.n} |`, "");
    md.push(`**Everything else (regression guard):** ${guardB.passed}/${guardB.attempts} → ${guardA.passed}/${guardA.attempts}`, "");
  }
  md.push(regressions.length ? `**Regressions:** ${regressions.join("; ")}` : "**Regressions:** none", "");
  if (improvements.length) md.push(`**Improvements:** ${improvements.join("; ")}`, "");
  for (const row of rows) {
    const multi = multiOf(row);
    md.push(`### \`${row.id}\``, "");
    md.push(`Passed ${row.sb?.passed ?? 0}/${row.sb?.attempts ?? 0} → ${row.sa?.passed ?? 0}/${row.sa?.attempts ?? 0}`, "");
    md.push("| Check | Kind | " + beforeLabel + " | " + afterLabel + " |", "| --- | --- | --- | --- |");
    for (const c of row.checks) {
      const f = (v?: number) => (v === undefined ? "–" : c.gate ? (multi ? pct(v * 100, 100) : v >= 1 ? "✅" : "❌") : v.toFixed(2));
      md.push(`| ${c.short} | ${c.gate ? "gate" : "score"} | ${f(c.vb)} | ${f(c.va)} |`);
    }
    md.push("");
  }
  md.push(`<sub>attempts per eval: ${attemptsNote} · generated ${generated} · traces in [Agent Runs](${PROJECT_URL})</sub>`);

  // ----- html, the shareable report -----
  const cell = (c: (typeof rows)[number]["checks"][number], v: number | undefined, multi: boolean) => {
    if (v === undefined) return `<td class="muted">–</td>`;
    if (c.gate) {
      const cls = v >= 1 ? "pass" : v <= 0 ? "fail" : "partial";
      const text = multi ? pct(v * 100, 100) : v >= 1 ? "Pass" : "Fail";
      return `<td><span class="pill ${cls}">${text}</span></td>`;
    }
    return `<td><span class="score"><span class="bar"><span style="width:${Math.round(v * 100)}%"></span></span>${v.toFixed(2)}</span></td>`;
  };
  const trendCell = (t: string) =>
    `<td class="trend ${t}">${{ better: "▲ better", worse: "▼ worse", same: "no change", new: "new", gone: "removed" }[t]}</td>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Agent Eval Report</title>
<style>
:root{--bg:#fafaf7;--card:#fff;--text:#1c211a;--muted:#6b7068;--line:#e6e4dc;--pass:#2f6b3a;--pass-bg:#e5f0e3;--fail:#9b3b33;--fail-bg:#f6e3e0;--partial:#8a6416;--partial-bg:#f5ecd6;--accent:#263022;--bar:#6b7a4b}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#141712;--card:#1c201a;--text:#ecebe4;--muted:#9a9e95;--line:#2d322a;--pass:#9fd3a6;--pass-bg:#22362a;--fail:#f0a59c;--fail-bg:#3d2522;--partial:#e8c77d;--partial-bg:#3a3020;--accent:#c4cab7;--bar:#a8b48a}}
:root[data-theme="dark"]{--bg:#141712;--card:#1c201a;--text:#ecebe4;--muted:#9a9e95;--line:#2d322a;--pass:#9fd3a6;--pass-bg:#22362a;--fail:#f0a59c;--fail-bg:#3d2522;--partial:#e8c77d;--partial-bg:#3a3020;--accent:#c4cab7;--bar:#a8b48a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1040px;margin:0 auto;padding:40px 16px 64px}
h1{font:600 30px/1.2 ui-serif,Georgia,serif;margin:0 0 6px;letter-spacing:-.01em}h2{font-size:17px;margin:40px 0 12px}
.sub{color:var(--muted);margin:0 0 28px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px}.card .k{color:var(--muted);font-size:13px}
.card .v{display:flex;align-items:baseline;gap:10px;margin-top:6px;font-variant-numeric:tabular-nums}.card .v b{font-size:24px}.card .v span{color:var(--muted)}
.callout{margin-top:16px;padding:12px 16px;border-radius:10px;border:1px solid var(--line);background:var(--card)}.callout.bad{border-color:var(--fail);}.callout ul{margin:6px 0 0;padding-left:18px}
.eval{background:var(--card);border:1px solid var(--line);border-radius:12px;margin-top:14px;overflow:hidden}
.eval header{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;padding:14px 16px;border-bottom:1px solid var(--line)}
.eval header code{font-weight:600}.eval header .meta{color:var(--muted);font-size:13px}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:9px 16px;text-align:left;border-bottom:1px solid var(--line);white-space:nowrap}
th{color:var(--muted);font-weight:500;font-size:13px}tr:last-child td{border-bottom:0}td.name{white-space:normal;min-width:220px}
.kind{color:var(--muted);font-size:12px}.pill{display:inline-block;padding:1px 9px;border-radius:999px;font-size:12px;font-weight:600}
.pill.pass{color:var(--pass);background:var(--pass-bg)}.pill.fail{color:var(--fail);background:var(--fail-bg)}.pill.partial{color:var(--partial);background:var(--partial-bg)}
.score{display:inline-flex;align-items:center;gap:8px}.bar{display:inline-block;width:64px;height:6px;border-radius:3px;background:var(--line);overflow:hidden}.bar span{display:block;height:100%;background:var(--bar)}
.trend{font-size:13px}.trend.better{color:var(--pass)}.trend.worse{color:var(--fail);font-weight:600}.trend.same,.muted{color:var(--muted)}
.runs{padding:10px 16px;color:var(--muted);font-size:12px;border-top:1px solid var(--line);overflow-wrap:anywhere}
footer{margin-top:32px;color:var(--muted);font-size:13px}a{color:inherit}
</style></head><body><main>
<h1>Agent eval report</h1>
<p class="sub">northstar coding agent · <strong>${escape(beforeLabel)}</strong> vs <strong>${escape(afterLabel)}</strong> · attempts per eval: ${escape(attemptsNote)} · ${generated}</p>
${
  ib.n || ia.n
    ? `<h2>Seasonal campaigns: what the change targets</h2>
<div class="cards">
<div class="card"><div class="k">Seasonal requests passed</div><div class="v"><span>${ib.passed}/${ib.n}</span>→<b>${ia.passed}/${ia.n}</b></div></div>
<div class="card"><div class="k">Existing page lines rewritten</div><div class="v"><span>${ib.evergreenLines}</span>→<b>${ia.evergreenLines}</b></div></div>
<div class="card"><div class="k">Campaign endings that needed code</div><div class="v"><span>${ib.takedownsWithCode}/${ib.n}</span>→<b>${ia.takedownsWithCode}/${ia.n}</b></div></div>
<div class="card"><div class="k">Put behind a flag</div><div class="v"><span>${ib.flagged}/${ib.n}</span>→<b>${ia.flagged}/${ia.n}</b></div></div>
</div>
<h2>Everything else: regression guard</h2>`
    : ""
}
<div class="cards">
<div class="card"><div class="k">${ib.n || ia.n ? "Other evals passed" : "Evals passed"}</div><div class="v"><span>${ib.n || ia.n ? `${guardB.passed}/${guardB.attempts}` : pct(tb.passed, tb.attempts)}</span>→<b>${ib.n || ia.n ? `${guardA.passed}/${guardA.attempts}` : pct(ta.passed, ta.attempts)}</b></div></div>
<div class="card"><div class="k">Regressions</div><div class="v"><b>${regressions.length}</b><span>${improvements.length} improved</span></div></div>
<div class="card"><div class="k">Total cost</div><div class="v"><span>${usd(tb.costUsd)}</span>→<b>${usd(ta.costUsd)}</b></div></div>
<div class="card"><div class="k">Avg time per eval</div><div class="v"><span>${mins(tb.avgMs)}</span>→<b>${mins(ta.avgMs)}</b></div></div>
</div>
${regressions.length ? `<div class="callout bad"><strong>Regressions</strong><ul>${regressions.map((r) => `<li>${escape(r)}</li>`).join("")}</ul></div>` : `<div class="callout"><strong>No regressions.</strong> Every check that passed before still passes.</div>`}
<h2>Evals</h2>
${rows
  .map(
    (row) => `<section class="eval"><header><code>${escape(row.id)}</code><span class="meta">passed ${row.sb?.passed ?? 0}/${row.sb?.attempts ?? 0} → ${row.sa?.passed ?? 0}/${row.sa?.attempts ?? 0} · ${usd(row.sb?.costUsd ?? 0)} → ${usd(row.sa?.costUsd ?? 0)} · ${row.sb?.toolCalls ?? 0} → ${row.sa?.toolCalls ?? 0} tool calls</span></header>
<div class="scroll"><table><thead><tr><th>Check</th><th>${escape(beforeLabel)}</th><th>${escape(afterLabel)}</th><th>Change</th></tr></thead><tbody>
${row.checks.map((c) => `<tr><td class="name">${escape(c.short)} <span class="kind">${c.gate ? "gate" : "score"}</span></td>${cell(c, c.vb, multiOf(row))}${cell(c, c.va, multiOf(row))}${trendCell(c.t)}</tr>`).join("\n")}
</tbody></table></div>
<div class="runs">Agent Runs · ${escape(beforeLabel)}: ${(row.sb?.sessions ?? []).map(escape).join(", ") || "–"} · ${escape(afterLabel)}: ${(row.sa?.sessions ?? []).map(escape).join(", ") || "–"}</div></section>`,
  )
  .join("\n")}
<footer>Targets: ${escape(before.url)} → ${escape(after.url)}. Gates must pass for an eval to pass; scores run from 0 to 1. Find each run by its ID in <a href="${PROJECT_URL}">Agent Runs</a>.</footer>
</main></body></html>`;

  return { md: md.join("\n"), html, regressions };
}

// ---------- main ----------

// --before-dir/--after-dir take comma-separated run folders, for runs made in several groups.
let beforeDirs = args["before-dir"]?.split(",") ?? [];
let afterDirs = args["after-dir"]?.split(",") ?? [];

if (!beforeDirs.length || !afterDirs.length) {
  if (!args.before || !args.after) {
    console.error("Pass --before <url> --after <url>, or --before-dir and --after-dir.");
    process.exit(2);
  }
  const groups = args.group!.length
    ? args.group!.map((spec) => {
        const [ids, repeat] = spec.split("=");
        return { ids: ids!.trim().split(/\s+/), repeat: repeat?.trim() || args.repeat! };
      })
    : [{ ids: args.only!, repeat: args.repeat! }];
  const existing = new Set(await runDirs());
  // The two targets run side by side; each target's groups run one after another.
  await Promise.all(
    [args.before, args.after].map(async (url) => {
      for (const group of groups) await runEvals(url, group.ids, group.repeat);
    }),
  );
  const fresh = (await runDirs()).filter((dir) => !existing.has(dir));
  for (const dir of fresh) {
    const summary = JSON.parse(await readFile(join(EVALS_DIR, dir, "summary.json"), "utf8"));
    const url = String(summary.target?.url ?? "").replace(/\/$/, "");
    if (url === args.before.replace(/\/$/, "")) beforeDirs.push(join(EVALS_DIR, dir));
    if (url === args.after.replace(/\/$/, "")) afterDirs.push(join(EVALS_DIR, dir));
  }
  if (!beforeDirs.length || !afterDirs.length) {
    console.error(`Couldn't find both runs' results in ${EVALS_DIR}.`);
    process.exit(1);
  }
}

const afterLabel = args["after-label"] ?? (args.pr ? `PR #${args.pr} preview` : "Candidate");
const report = buildReport(await readRun(beforeDirs), await readRun(afterDirs), args["before-label"]!, afterLabel);
const out = join(ROOT, ".eve", "reports", new Date().toISOString().replace(/[:.]/g, "-"));
await mkdir(out, { recursive: true });
await writeFile(join(out, "report.md"), report.md);
await writeFile(join(out, "report.html"), report.html);
console.log(`\nReport: ${join(out, "report.html")}`);

if (args.pr) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn("gh", ["pr", "comment", args.pr!, "--repo", REPO, "--body-file", join(out, "report.md")], { stdio: "inherit" });
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`gh pr comment exited ${code}`))));
  });
}
