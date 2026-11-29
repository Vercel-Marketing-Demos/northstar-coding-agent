import { installCodeTooling } from "eve/extensions/code/sandbox";
import { defineSandbox } from "eve/sandbox";
import { VercelSandbox } from "eve/sandbox/vercel";

import { BRAND_DRIVE, BRAND_MOUNT, SANDBOX_REGION } from "./lib/brand-drive";

// Vercel Sandbox provides the mutable network policy that keeps GitHub
// credentials at the firewall instead of inside the sandbox.
export const environment = VercelSandbox.environment({
  region: SANDBOX_REGION,
  prepare: (sandbox) => installCodeTooling(sandbox),
});

// Every session mounts the Northern Goods brand kit read-only at /brand. A snapshot
// mount lets any number of sessions read the Drive at once.
export default defineSandbox(() =>
  environment.open({
    mounts: { [BRAND_MOUNT]: { drive: BRAND_DRIVE, mode: "snapshot" } },
  }),
);
