import { Hono } from 'hono';
import { cors } from 'hono/cors';
import {
  addComment,
  addReport,
  attachTags,
  castVote,
  getProblem,
  insertProblem,
  listComments,
  listProblems,
  tallyForUser,
} from './db';
import { parseTex } from './ai';
import type { Env } from './types';

const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'DELETE'] }));

// ---------- Health ----------
app.get('/api/health', (c) => c.json({ ok: true, ts: Date.now() }));

// ---------- Problems ----------
app.get('/api/problems', async (c) => {
  const sort = (c.req.query('sort') as 'top' | 'new' | undefined) ?? 'top';
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const tag = c.req.query('tag') ?? undefined;
  const items = await listProblems(c.env, { sort, limit, offset, tag });
  return c.json({ items });
});

app.get('/api/problems/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isFinite(id)) return c.json({ error: 'bad id' }, 400);
  const p = await getProblem(c.env, id);
  if (!p) return c.json({ error: 'not found' }, 404);

  const voter = c.req.query('voter') ?? '';
  const userVote = voter ? await tallyForUser(c.env, id, voter) : null;
  return c.json({ problem: p, userVote });
});

// Manual creation (LaTeX entered directly in the editor, no AI parse).
app.post('/api/problems', async (c) => {
  const body = await c.req.json<{
    title: string;
    statement_tex: string;
    solution_tex?: string;
    difficulty?: number;
    source?: string;
    tags?: string[];
    uploader?: string;
  }>();
  if (!body.title?.trim() || !body.statement_tex?.trim())
    return c.json({ error: 'title and statement_tex required' }, 400);

  const id = await insertProblem(c.env, body);
  return c.json({ id });
});

// ---------- Votes ----------
app.post('/api/problems/:id/vote', async (c) => {
  const id = Number(c.req.param('id'));
  const { target = 'problem', value, voter } = await c.req.json<{
    target?: 'problem' | 'solution';
    value: -1 | 0 | 1;
    voter: string;
  }>();
  if (!voter) return c.json({ error: 'voter required' }, 400);
  if (![-1, 0, 1].includes(value)) return c.json({ error: 'bad value' }, 400);

  await castVote(c.env, id, target, voter, value);
  const p = await getProblem(c.env, id);
  return c.json({ ok: true, score: p?.score, upvotes: p?.upvotes, downvotes: p?.downvotes });
});

// ---------- Comments ----------
app.get('/api/problems/:id/comments', async (c) => {
  const id = Number(c.req.param('id'));
  const target = c.req.query('target') as 'problem' | 'solution' | undefined;
  const items = await listComments(c.env, id, target);
  return c.json({ items });
});

app.post('/api/problems/:id/comments', async (c) => {
  const id = Number(c.req.param('id'));
  const { target = 'problem', body, author } = await c.req.json<{
    target?: 'problem' | 'solution';
    body: string;
    author?: string;
  }>();
  const trimmed = (body ?? '').trim();
  if (!trimmed) return c.json({ error: 'body required' }, 400);
  if (trimmed.length > 5000) return c.json({ error: 'body too long' }, 400);
  const cid = await addComment(c.env, id, target, trimmed, author);
  return c.json({ id: cid });
});

// ---------- Reports ----------
app.post('/api/problems/:id/report', async (c) => {
  const id = Number(c.req.param('id'));
  const { target = 'problem', reason, reporter } = await c.req.json<{
    target?: 'problem' | 'solution' | 'tag';
    reason: string;
    reporter?: string;
  }>();
  const trimmed = (reason ?? '').trim();
  if (!trimmed) return c.json({ error: 'reason required' }, 400);
  const rid = await addReport(c.env, id, target, trimmed, reporter);
  return c.json({ id: rid });
});

// ---------- Upload (.tex -> AI parse -> insert) ----------
app.post('/api/upload', async (c) => {
  const ct = c.req.header('content-type') ?? '';
  let texContent = '';
  let originalName = `upload-${Date.now()}.tex`;
  let uploader: string | undefined;
  let autoCreate = true;

  if (ct.includes('multipart/form-data')) {
    const form = await c.req.formData();
    const file = form.get('file') as unknown as
      | { size: number; name?: string; text(): Promise<string> }
      | null;
    if (!file || typeof file.text !== 'function')
      return c.json({ error: 'file field required' }, 400);
    if (file.size > 1_000_000) return c.json({ error: 'file too large (max 1 MB)' }, 413);
    texContent = await file.text();
    originalName = file.name || originalName;
    uploader = (form.get('uploader') as string) || undefined;
    autoCreate = (form.get('auto_create') as string) !== 'false';
  } else if (ct.includes('application/json')) {
    const body = await c.req.json<{ tex: string; uploader?: string; auto_create?: boolean }>();
    texContent = body.tex ?? '';
    uploader = body.uploader;
    autoCreate = body.auto_create !== false;
  } else {
    return c.json({ error: 'unsupported content-type' }, 415);
  }

  if (!texContent.trim()) return c.json({ error: 'empty tex' }, 400);

  // Save raw upload to R2 (best-effort).
  const objectKey = `uploads/${Date.now()}-${crypto.randomUUID()}-${originalName}`.slice(0, 256);
  try {
    await c.env.TEX_BUCKET.put(objectKey, texContent, {
      httpMetadata: { contentType: 'application/x-tex' },
    });
  } catch (e) {
    // Non-fatal: still try to parse and create the problem.
    console.warn('R2 put failed', e);
  }

  let parsed;
  try {
    parsed = await parseTex(c.env, texContent);
  } catch (e) {
    return c.json(
      {
        error: 'ai_parse_failed',
        message: (e as Error).message,
        object_key: objectKey,
      },
      502
    );
  }

  if (!autoCreate) {
    return c.json({ preview: parsed, object_key: objectKey });
  }

  const id = await insertProblem(c.env, {
    title: parsed.title,
    statement_tex: parsed.statement_tex,
    solution_tex: parsed.solution_tex,
    difficulty: parsed.difficulty,
    source: parsed.source,
    tex_object_key: objectKey,
    uploader,
    tags: parsed.tags,
  });

  return c.json({ id, parsed, object_key: objectKey });
});

// Re-parse / preview only (no DB write) – used by the upload form to show a preview.
app.post('/api/preview', async (c) => {
  const { tex } = await c.req.json<{ tex: string }>();
  if (!tex?.trim()) return c.json({ error: 'tex required' }, 400);
  try {
    const parsed = await parseTex(c.env, tex);
    return c.json({ parsed });
  } catch (e) {
    return c.json({ error: 'ai_parse_failed', message: (e as Error).message }, 502);
  }
});

// Tags endpoint – useful for the filter UI.
app.get('/api/tags', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT t.name, COUNT(pt.problem_id) AS n
     FROM tags t LEFT JOIN problem_tags pt ON pt.tag_id = t.id
     GROUP BY t.id ORDER BY n DESC, t.name ASC`
  ).all<{ name: string; n: number }>();
  return c.json({ items: results });
});

// Attach extra tags after creation.
app.post('/api/problems/:id/tags', async (c) => {
  const id = Number(c.req.param('id'));
  const { tags } = await c.req.json<{ tags: string[] }>();
  if (!Array.isArray(tags) || !tags.length) return c.json({ error: 'tags required' }, 400);
  await attachTags(c.env, id, tags);
  return c.json({ ok: true });
});

// SPA fallback – any non-/api request is served by the static asset binding.
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
