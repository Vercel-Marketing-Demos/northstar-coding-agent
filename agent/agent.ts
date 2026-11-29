import { defineAgent } from "eve";

// Claude Sonnet 5.5 keeps demo and eval runs inexpensive. Use anthropic/claude-opus-5.5
// for the hardest coding work.
export default defineAgent({
  model: "anthropic/claude-sonnet-5.5",
  reasoning: "medium",
});
