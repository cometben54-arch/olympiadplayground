import type { AiParseResult, Env } from './types';

const SYSTEM_PROMPT = `You are an expert mathematics olympiad editor. You will receive raw LaTeX
content uploaded by a user. The content may contain a single problem, an optional solution, and
miscellaneous preamble.

Extract structured fields and return STRICT JSON (no markdown, no commentary) with this shape:

{
  "title":         string,           // <= 80 chars, descriptive
  "statement_tex": string,           // problem statement in LaTeX (no \\documentclass, no \\begin{document})
  "solution_tex":  string,           // solution / hints in LaTeX, "" if absent
  "difficulty":    integer,          // 1 (easy) .. 10 (IMO P3+)
  "tags":          string[],         // 1..6 lowercase kebab-case topic tags
  "source":        string            // contest/source if visible, else ""
}

Rules:
- Preserve original LaTeX math; do not paraphrase the statement.
- Strip preamble, packages, page geometry, author blocks.
- If multiple problems are present, pick the first complete one.
- Use canonical tags like: number-theory, combinatorics, algebra, geometry,
  inequality, functional-equation, polynomial, graph-theory, probability.`;

function stripCodeFence(s: string): string {
  return s
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
}

function extractJson(s: string): string {
  const cleaned = stripCodeFence(s);
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('AI response did not contain JSON');
  return cleaned.slice(start, end + 1);
}

function validate(obj: unknown): AiParseResult {
  if (!obj || typeof obj !== 'object') throw new Error('AI JSON not an object');
  const o = obj as Record<string, unknown>;
  const title = String(o.title ?? '').slice(0, 200).trim();
  const statement_tex = String(o.statement_tex ?? '').trim();
  const solution_tex = String(o.solution_tex ?? '').trim();
  const difficultyRaw = Number(o.difficulty ?? 0);
  const difficulty = Math.max(1, Math.min(10, Math.round(difficultyRaw || 5)));
  const tagsArr = Array.isArray(o.tags) ? o.tags : [];
  const tags = tagsArr
    .map((t) => String(t).toLowerCase().trim())
    .filter(Boolean)
    .slice(0, 8);
  const source = String(o.source ?? '').trim();
  if (!statement_tex) throw new Error('AI returned empty statement_tex');
  if (!title) throw new Error('AI returned empty title');
  return { title, statement_tex, solution_tex, difficulty, tags, source };
}

async function callWorkersAI(env: Env, tex: string): Promise<string> {
  const out = await env.AI.run(env.AI_MODEL as keyof AiModels, {
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `Raw LaTeX:\n\n${tex}` },
    ],
    response_format: { type: 'json_object' },
  } as any);
  // Workers AI returns either { response: string } or a stream; here we ask for non-stream.
  if (typeof (out as any)?.response === 'string') return (out as any).response as string;
  return JSON.stringify(out);
}

async function callAnthropic(env: Env, tex: string): Promise<string> {
  if (!env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY not configured');
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: env.ANTHROPIC_MODEL,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: `Raw LaTeX:\n\n${tex}` }],
    }),
  });
  if (!resp.ok) throw new Error(`Anthropic API ${resp.status}: ${await resp.text()}`);
  const data = (await resp.json()) as { content?: Array<{ type: string; text: string }> };
  const text = (data.content ?? [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n');
  if (!text) throw new Error('Anthropic returned no text');
  return text;
}

export async function parseTex(env: Env, tex: string): Promise<AiParseResult> {
  // Truncate huge uploads to keep AI cost bounded.
  const trimmed = tex.length > 60_000 ? tex.slice(0, 60_000) : tex;

  const raw =
    env.AI_PROVIDER === 'anthropic'
      ? await callAnthropic(env, trimmed)
      : await callWorkersAI(env, trimmed);

  const json = extractJson(raw);
  const parsed = JSON.parse(json) as unknown;
  return validate(parsed);
}
