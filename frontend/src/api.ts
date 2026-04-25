export interface ProblemListItem {
  id: number;
  title: string;
  difficulty: number | null;
  upvotes: number;
  downvotes: number;
  score: number;
  tags: string[];
  created_at: number;
}

export interface ProblemDetail {
  id: number;
  title: string;
  statement_tex: string;
  solution_tex: string | null;
  difficulty: number | null;
  source: string | null;
  tags: string[];
  upvotes: number;
  downvotes: number;
  score: number;
  created_at: number;
  uploader: string | null;
}

export interface CommentRow {
  id: number;
  problem_id: number;
  target_type: 'problem' | 'solution';
  author: string | null;
  body: string;
  created_at: number;
}

export interface AiPreview {
  title: string;
  statement_tex: string;
  solution_tex: string;
  difficulty: number;
  tags: string[];
  source?: string;
}

const json = async <T,>(p: Response | Promise<Response>): Promise<T> => {
  const r = await p;
  if (!r.ok) {
    const text = await r.text();
    throw new Error(`${r.status} ${text}`);
  }
  return (await r.json()) as T;
};

export const api = {
  listProblems: (sort: 'top' | 'new' = 'top', tag?: string) =>
    json<{ items: ProblemListItem[] }>(
      fetch(`/api/problems?sort=${sort}${tag ? `&tag=${encodeURIComponent(tag)}` : ''}`)
    ),
  getProblem: (id: number, voter: string) =>
    json<{ problem: ProblemDetail; userVote: Record<string, number> | null }>(
      fetch(`/api/problems/${id}?voter=${encodeURIComponent(voter)}`)
    ),
  vote: (id: number, target: 'problem' | 'solution', value: -1 | 0 | 1, voter: string) =>
    json<{ ok: boolean; score: number; upvotes: number; downvotes: number }>(
      fetch(`/api/problems/${id}/vote`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ target, value, voter }),
      })
    ),
  listComments: (id: number, target?: 'problem' | 'solution') =>
    json<{ items: CommentRow[] }>(
      fetch(`/api/problems/${id}/comments${target ? `?target=${target}` : ''}`)
    ),
  addComment: (id: number, target: 'problem' | 'solution', body: string, author?: string) =>
    json<{ id: number }>(
      fetch(`/api/problems/${id}/comments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ target, body, author }),
      })
    ),
  report: (
    id: number,
    target: 'problem' | 'solution' | 'tag',
    reason: string,
    reporter?: string
  ) =>
    json<{ id: number }>(
      fetch(`/api/problems/${id}/report`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ target, reason, reporter }),
      })
    ),
  uploadTex: (file: File, uploader: string, autoCreate = true) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('uploader', uploader);
    fd.append('auto_create', String(autoCreate));
    return json<{ id?: number; preview?: AiPreview; parsed?: AiPreview; object_key: string }>(
      fetch('/api/upload', { method: 'POST', body: fd })
    );
  },
  uploadTexInline: (tex: string, uploader: string, autoCreate = true) =>
    json<{ id?: number; preview?: AiPreview; parsed?: AiPreview; object_key: string }>(
      fetch('/api/upload', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tex, uploader, auto_create: autoCreate }),
      })
    ),
  preview: (tex: string) =>
    json<{ parsed: AiPreview }>(
      fetch('/api/preview', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tex }),
      })
    ),
  createManual: (p: {
    title: string;
    statement_tex: string;
    solution_tex?: string;
    difficulty?: number;
    source?: string;
    tags?: string[];
    uploader?: string;
  }) =>
    json<{ id: number }>(
      fetch('/api/problems', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(p),
      })
    ),
  listTags: () =>
    json<{ items: { name: string; n: number }[] }>(fetch('/api/tags')),
};

// Pseudonymous client id, persisted locally. No PII; just used for vote uniqueness.
export function getClientId(): string {
  const KEY = 'op_client_id';
  let v = localStorage.getItem(KEY);
  if (!v) {
    v = crypto.randomUUID();
    localStorage.setItem(KEY, v);
  }
  return v;
}

export function getHandle(): string {
  return localStorage.getItem('op_handle') || '';
}

export function setHandle(h: string) {
  localStorage.setItem('op_handle', h);
}
