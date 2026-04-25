export interface Env {
  DB: D1Database;
  TEX_BUCKET: R2Bucket;
  AI: Ai;
  ASSETS: Fetcher;
  AI_PROVIDER: 'workers-ai' | 'anthropic';
  AI_MODEL: string;
  ANTHROPIC_MODEL: string;
  ANTHROPIC_API_KEY?: string;
}

export type TargetType = 'problem' | 'solution';
export type ReportTarget = 'problem' | 'solution' | 'tag';

export interface ProblemRow {
  id: number;
  title: string;
  statement_tex: string;
  solution_tex: string | null;
  difficulty: number | null;
  source: string | null;
  tex_object_key: string | null;
  uploader: string | null;
  created_at: number;
  updated_at: number;
  upvotes: number;
  downvotes: number;
  score: number;
}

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

export interface AiParseResult {
  title: string;
  statement_tex: string;
  solution_tex: string;
  difficulty: number;
  tags: string[];
  source?: string;
}
