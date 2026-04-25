-- Sample data so the leaderboard isn't empty on first deploy.
INSERT INTO problems (title, statement_tex, solution_tex, difficulty, source, uploader, upvotes, downvotes, score)
VALUES
  ('IMO 2023 Problem 1',
   'Determine all composite integers $n>1$ that satisfy the following property: if $d_1, d_2, \ldots, d_k$ are all the positive divisors of $n$ with $1 = d_1 < d_2 < \cdots < d_k = n$, then $d_i$ divides $d_{i+1} + d_{i+2}$ for every $1 \le i \le k-2$.',
   'The answer is $n = p^a$ for any prime $p$ and integer $a \ge 2$. \\par\\textbf{Sketch.} Show divisor chain forces a prime power; verify all such $n$ work.',
   8, 'IMO 2023', 'seed', 12, 1, 11),
  ('Putnam 2022 A1',
   'Determine all real numbers $\alpha$ such that, for every positive integer $n$, the integer $\lfloor \alpha n \rfloor$ is even iff $n$ is even.',
   'Answer: $\alpha \in [2k, 2k+1)$ for some integer $k$.\\par Sketch via Beatty-style analysis.',
   5, 'Putnam 2022', 'seed', 6, 0, 6);

INSERT INTO tags (name) VALUES ('number-theory'), ('combinatorics'), ('algebra'), ('geometry'), ('inequality');

INSERT INTO problem_tags (problem_id, tag_id)
SELECT 1, id FROM tags WHERE name = 'number-theory';

INSERT INTO problem_tags (problem_id, tag_id)
SELECT 2, id FROM tags WHERE name IN ('algebra','number-theory');
