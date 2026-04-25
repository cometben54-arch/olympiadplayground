import type { Env, ProblemListItem, ProblemRow } from './types';

export async function listProblems(
  env: Env,
  opts: { sort?: 'top' | 'new'; limit?: number; offset?: number; tag?: string }
): Promise<ProblemListItem[]> {
  const limit = Math.min(opts.limit ?? 50, 200);
  const offset = opts.offset ?? 0;
  const order =
    opts.sort === 'new'
      ? 'p.created_at DESC'
      : 'p.score DESC, p.upvotes DESC, p.created_at DESC';

  const tagFilter = opts.tag
    ? 'JOIN problem_tags pt ON pt.problem_id = p.id JOIN tags t ON t.id = pt.tag_id AND t.name = ?'
    : '';

  const sql = `
    SELECT p.id, p.title, p.difficulty, p.upvotes, p.downvotes, p.score, p.created_at,
           (SELECT GROUP_CONCAT(t2.name, ',')
              FROM problem_tags pt2 JOIN tags t2 ON t2.id = pt2.tag_id
              WHERE pt2.problem_id = p.id) AS tag_csv
    FROM problems p
    ${tagFilter}
    ORDER BY ${order}
    LIMIT ? OFFSET ?
  `;
  const stmt = opts.tag
    ? env.DB.prepare(sql).bind(opts.tag, limit, offset)
    : env.DB.prepare(sql).bind(limit, offset);

  const { results } = await stmt.all<ProblemListItem & { tag_csv: string | null }>();
  return results.map((r) => ({
    id: r.id,
    title: r.title,
    difficulty: r.difficulty,
    upvotes: r.upvotes,
    downvotes: r.downvotes,
    score: r.score,
    tags: r.tag_csv ? r.tag_csv.split(',').filter(Boolean) : [],
    created_at: r.created_at,
  }));
}

export async function getProblem(env: Env, id: number) {
  const row = await env.DB.prepare(`SELECT * FROM problems WHERE id = ?`).bind(id).first<ProblemRow>();
  if (!row) return null;
  const tags = await env.DB.prepare(
    `SELECT t.name FROM tags t JOIN problem_tags pt ON pt.tag_id = t.id WHERE pt.problem_id = ?`
  )
    .bind(id)
    .all<{ name: string }>();
  return { ...row, tags: tags.results.map((t) => t.name) };
}

export async function insertProblem(
  env: Env,
  p: {
    title: string;
    statement_tex: string;
    solution_tex?: string;
    difficulty?: number;
    source?: string;
    tex_object_key?: string;
    uploader?: string;
    tags?: string[];
  }
): Promise<number> {
  const res = await env.DB.prepare(
    `INSERT INTO problems (title, statement_tex, solution_tex, difficulty, source, tex_object_key, uploader)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      p.title,
      p.statement_tex,
      p.solution_tex ?? null,
      p.difficulty ?? null,
      p.source ?? null,
      p.tex_object_key ?? null,
      p.uploader ?? null
    )
    .run();
  const problemId = Number(res.meta.last_row_id);

  if (p.tags?.length) await attachTags(env, problemId, p.tags);
  return problemId;
}

export async function attachTags(env: Env, problemId: number, tags: string[]) {
  const cleaned = Array.from(new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean)));
  if (!cleaned.length) return;

  const inserts = cleaned.map((name) =>
    env.DB.prepare(`INSERT OR IGNORE INTO tags (name) VALUES (?)`).bind(name)
  );
  await env.DB.batch(inserts);

  const placeholders = cleaned.map(() => '?').join(',');
  const tagRows = await env.DB.prepare(`SELECT id, name FROM tags WHERE name IN (${placeholders})`)
    .bind(...cleaned)
    .all<{ id: number; name: string }>();

  const links = tagRows.results.map((t) =>
    env.DB.prepare(`INSERT OR IGNORE INTO problem_tags (problem_id, tag_id) VALUES (?, ?)`).bind(
      problemId,
      t.id
    )
  );
  if (links.length) await env.DB.batch(links);
}

export async function castVote(
  env: Env,
  problemId: number,
  targetType: 'problem' | 'solution',
  voter: string,
  value: -1 | 0 | 1
) {
  const existing = await env.DB.prepare(
    `SELECT value FROM votes WHERE problem_id=? AND target_type=? AND voter=?`
  )
    .bind(problemId, targetType, voter)
    .first<{ value: number }>();

  if (value === 0) {
    if (existing) {
      await env.DB.prepare(
        `DELETE FROM votes WHERE problem_id=? AND target_type=? AND voter=?`
      )
        .bind(problemId, targetType, voter)
        .run();
    }
  } else if (existing) {
    await env.DB.prepare(
      `UPDATE votes SET value=?, created_at=strftime('%s','now')
       WHERE problem_id=? AND target_type=? AND voter=?`
    )
      .bind(value, problemId, targetType, voter)
      .run();
  } else {
    await env.DB.prepare(
      `INSERT INTO votes (problem_id, target_type, voter, value) VALUES (?, ?, ?, ?)`
    )
      .bind(problemId, targetType, voter, value)
      .run();
  }

  // Recompute denormalized counters for the problem (statement-level only).
  if (targetType === 'problem') {
    await env.DB.prepare(
      `UPDATE problems SET
         upvotes   = (SELECT COUNT(*) FROM votes WHERE problem_id=? AND target_type='problem' AND value= 1),
         downvotes = (SELECT COUNT(*) FROM votes WHERE problem_id=? AND target_type='problem' AND value=-1),
         score     = (SELECT COALESCE(SUM(value),0) FROM votes WHERE problem_id=? AND target_type='problem'),
         updated_at= strftime('%s','now')
       WHERE id = ?`
    )
      .bind(problemId, problemId, problemId, problemId)
      .run();
  }
}

export async function tallyForUser(env: Env, problemId: number, voter: string) {
  const rows = await env.DB.prepare(
    `SELECT target_type, value FROM votes WHERE problem_id=? AND voter=?`
  )
    .bind(problemId, voter)
    .all<{ target_type: string; value: number }>();
  const out: Record<string, number> = { problem: 0, solution: 0 };
  for (const r of rows.results) out[r.target_type] = r.value;
  return out;
}

export async function listComments(env: Env, problemId: number, targetType?: 'problem' | 'solution') {
  const sql = targetType
    ? `SELECT * FROM comments WHERE problem_id=? AND target_type=? ORDER BY created_at DESC LIMIT 200`
    : `SELECT * FROM comments WHERE problem_id=? ORDER BY created_at DESC LIMIT 200`;
  const stmt = targetType
    ? env.DB.prepare(sql).bind(problemId, targetType)
    : env.DB.prepare(sql).bind(problemId);
  const { results } = await stmt.all();
  return results;
}

export async function addComment(
  env: Env,
  problemId: number,
  targetType: 'problem' | 'solution',
  body: string,
  author?: string
) {
  const res = await env.DB.prepare(
    `INSERT INTO comments (problem_id, target_type, author, body) VALUES (?, ?, ?, ?)`
  )
    .bind(problemId, targetType, author ?? null, body)
    .run();
  return Number(res.meta.last_row_id);
}

export async function addReport(
  env: Env,
  problemId: number,
  targetType: 'problem' | 'solution' | 'tag',
  reason: string,
  reporter?: string
) {
  const res = await env.DB.prepare(
    `INSERT INTO reports (problem_id, target_type, reporter, reason) VALUES (?, ?, ?, ?)`
  )
    .bind(problemId, targetType, reporter ?? null, reason)
    .run();
  return Number(res.meta.last_row_id);
}
