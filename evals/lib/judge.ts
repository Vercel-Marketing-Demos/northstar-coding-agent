import { generateText } from "ai";

// A pass/fail judge on a Claude model through AI Gateway. eve's built-in t.judge needs a
// decision model, and this team's AI Gateway doesn't enable any, so evals grade with this
// through t.score(). It runs in the eval process with the same Vercel OIDC credentials.
const JUDGE_MODEL = "anthropic/claude-sonnet-5.5";

export async function judge(criteria: string, response: string): Promise<{ score: number; message: string }> {
  const { text } = await generateText({
    model: JUDGE_MODEL,
    system:
      'You grade an AI agent\'s response against one criterion. Reply with JSON only: {"pass": true or false, "reason": "one sentence"}.',
    prompt: `Criterion: ${criteria}\n\nResponse to grade:\n"""\n${response}\n"""`,
  });
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  const verdict = JSON.parse(json) as { pass: boolean; reason: string };
  return { score: verdict.pass ? 1 : 0, message: verdict.reason };
}
