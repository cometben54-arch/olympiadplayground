import { useState } from 'react';
import { api, getClientId } from '../api';

export function VoteButtons({
  problemId,
  target,
  initial,
  userValue,
}: {
  problemId: number;
  target: 'problem' | 'solution';
  initial: { upvotes: number; downvotes: number; score: number };
  userValue: number; // -1 | 0 | 1
}) {
  const [state, setState] = useState(initial);
  const [you, setYou] = useState(userValue);
  const [busy, setBusy] = useState(false);

  async function cast(v: -1 | 1) {
    if (busy) return;
    setBusy(true);
    const next = (you === v ? 0 : v) as -1 | 0 | 1;
    try {
      const r = await api.vote(problemId, target, next, getClientId());
      setYou(next);
      setState({ upvotes: r.upvotes, downvotes: r.downvotes, score: r.score });
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="vote">
      <button className={you === 1 ? 'on' : ''} onClick={() => cast(1)} disabled={busy}>
        ▲ {state.upvotes}
      </button>
      <span className="score">{state.score}</span>
      <button className={you === -1 ? 'on' : ''} onClick={() => cast(-1)} disabled={busy}>
        ▼ {state.downvotes}
      </button>
    </div>
  );
}
