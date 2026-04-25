import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ProblemDetail as P } from '../api';
import { Latex } from '../components/Latex';
import { VoteButtons } from '../components/VoteButtons';
import { Comments } from '../components/Comments';
import { ReportButton } from '../components/ReportButton';
import { getClientId } from '../api';

export function ProblemDetail() {
  const { id } = useParams();
  const pid = Number(id);
  const [problem, setProblem] = useState<P | null>(null);
  const [userVote, setUserVote] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!Number.isFinite(pid)) return;
    api
      .getProblem(pid, getClientId())
      .then((r) => {
        setProblem(r.problem);
        setUserVote(r.userVote ?? {});
      })
      .catch((e) => setError((e as Error).message));
  }, [pid]);

  if (error) return <div className="page error">Error: {error}</div>;
  if (!problem) return <div className="page">Loading…</div>;

  return (
    <div className="page">
      <Link to="/" className="back">
        ← back
      </Link>
      <header className="problem-header">
        <h1>{problem.title}</h1>
        <div className="meta">
          {problem.source && <span className="source">{problem.source}</span>}
          {problem.difficulty != null && <span className="diff">difficulty {problem.difficulty}/10</span>}
          {problem.tags.map((t) => (
            <Link key={t} className="tag" to={`/?tag=${encodeURIComponent(t)}`}>
              #{t}
            </Link>
          ))}
        </div>
      </header>

      <section className="block">
        <header className="block-head">
          <h2>Statement</h2>
          <div className="block-actions">
            <VoteButtons
              problemId={problem.id}
              target="problem"
              initial={{
                upvotes: problem.upvotes,
                downvotes: problem.downvotes,
                score: problem.score,
              }}
              userValue={(userVote.problem ?? 0) as -1 | 0 | 1}
            />
            <ReportButton problemId={problem.id} target="problem" />
          </div>
        </header>
        <Latex source={problem.statement_tex} />
      </section>

      {problem.solution_tex && (
        <section className="block">
          <header className="block-head">
            <h2>Solution / Analysis</h2>
            <div className="block-actions">
              <VoteButtons
                problemId={problem.id}
                target="solution"
                initial={{ upvotes: 0, downvotes: 0, score: 0 }}
                userValue={(userVote.solution ?? 0) as -1 | 0 | 1}
              />
              <ReportButton problemId={problem.id} target="solution" />
            </div>
          </header>
          <Latex source={problem.solution_tex} />
        </section>
      )}

      <Comments problemId={problem.id} target="problem" />
      {problem.solution_tex && <Comments problemId={problem.id} target="solution" />}
    </div>
  );
}
