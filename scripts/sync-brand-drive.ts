// Copies drives/northern-goods-brand/ into the northern-goods-brand Vercel Drive, replacing
// what's there. The agent mounts that Drive read-only at /brand (agent/sandbox.ts).
//
// The Drive is the source of truth the agent reads. This folder is the seed copy, so the
// marketing team can also change the Drive directly.
//
// Run with `pnpm brand:sync` after `vercel env pull`, which provides the OIDC credentials.
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

import { Drive } from "@vercel/drives";
import { Sandbox } from "@vercel/sandbox";

import { BRAND_DRIVE, BRAND_MOUNT, SANDBOX_REGION } from "../agent/lib/brand-drive.ts";

const SOURCE = join(import.meta.dirname, "..", "drives", BRAND_DRIVE);

async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
}

const drive = await Drive.getOrCreate({ name: BRAND_DRIVE, region: SANDBOX_REGION });
console.log(`Drive ${drive.name} (${drive.driveId}) in ${drive.region}`);

// A Drive allows one read-write mount at a time, so this needs no agent session writing to it.
const sandbox = await Sandbox.create({ region: SANDBOX_REGION, timeout: 5 * 60 * 1000, mounts: { [BRAND_MOUNT]: drive } });
try {
  await sandbox.runCommand({ cmd: "sh", args: ["-c", `find ${BRAND_MOUNT} -mindepth 1 -delete`] });
  const files = await listFiles(SOURCE);
  const dirs = [...new Set(files.map((file) => join(BRAND_MOUNT, relative(SOURCE, file), "..")))];
  await sandbox.runCommand({ cmd: "mkdir", args: ["-p", ...dirs] });
  await sandbox.writeFiles(
    await Promise.all(files.map(async (file) => ({ path: join(BRAND_MOUNT, relative(SOURCE, file)), content: await readFile(file) }))),
  );
  const listing = await sandbox.runCommand({ cmd: "find", args: [BRAND_MOUNT, "-type", "f"] });
  console.log(await listing.stdout());
  console.log(`Synced ${files.length} files.`);
} finally {
  await sandbox.stop();
}
