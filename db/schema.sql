-- Olympiad Playground D1 schema
-- Run with: wrangler d1 execute olympiad-db --file=db/schema.sql

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS problems (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  title           TEXT NOT NULL,
  statement_tex   TEXT NOT NULL,
  solution_tex    TEXT,
  difficulty      INTEGER,                     -- 1..10
  source          TEXT,
  tex_object_key  TEXT,                        -- R2 key for the original upload
  uploader        TEXT,                        -- pseudonymous handle
  created_at      INTEGER NOT NULL DEFAULT (strftime('%s','now')),
  updated_at      INTEGER NOT NULL DEFAULT (strftime('%s','now')),
  upvotes         INTEGER NOT NULL DEFAULT 0,
  downvotes       INTEGER NOT NULL DEFAULT 0,
  score           INTEGER NOT NULL DEFAULT 0   -- upvotes - downvotes (denormalized)
);

CREATE TABLE IF NOT EXISTS tags (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  name  TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS problem_tags (
  problem_id  INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  tag_id      INTEGER NOT NULL REFERENCES tags(id)     ON DELETE CASCADE,
  PRIMARY KEY (problem_id, tag_id)
);

-- target_type: 'problem' | 'solution'
CREATE TABLE IF NOT EXISTS votes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  problem_id   INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  target_type  TEXT NOT NULL CHECK (target_type IN ('problem','solution')),
  voter        TEXT NOT NULL,                 -- pseudonymous client id
  value        INTEGER NOT NULL CHECK (value IN (-1, 1)),
  created_at   INTEGER NOT NULL DEFAULT (strftime('%s','now')),
  UNIQUE (problem_id, target_type, voter)
);

CREATE INDEX IF NOT EXISTS idx_votes_problem ON votes(problem_id);

CREATE TABLE IF NOT EXISTS comments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  problem_id   INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  target_type  TEXT NOT NULL CHECK (target_type IN ('problem','solution')),
  author       TEXT,
  body         TEXT NOT NULL,
  created_at   INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);

CREATE INDEX IF NOT EXISTS idx_comments_problem ON comments(problem_id);

CREATE TABLE IF NOT EXISTS reports (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  problem_id   INTEGER NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
  target_type  TEXT NOT NULL CHECK (target_type IN ('problem','solution','tag')),
  reporter     TEXT,
  reason       TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','triaged','resolved','rejected')),
  created_at   INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);

CREATE INDEX IF NOT EXISTS idx_reports_problem ON reports(problem_id);
CREATE INDEX IF NOT EXISTS idx_reports_status  ON reports(status);

-- Ranking view: ordered by score, then upvotes
CREATE VIEW IF NOT EXISTS v_problem_ranking AS
SELECT id, title, difficulty, score, upvotes, downvotes, created_at
FROM problems
ORDER BY score DESC, upvotes DESC, created_at DESC;
