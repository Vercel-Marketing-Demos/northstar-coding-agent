import { defineEvalConfig } from "eve/evals";

// Coding evals do real work in a real sandbox: clone the store, edit it, build it.
// Each one takes several minutes, so they get a long timeout and run a few at a time.
export default defineEvalConfig({
  timeoutMs: 45 * 60 * 1000,
  maxConcurrency: 3,
});
