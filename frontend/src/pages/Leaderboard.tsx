import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ProblemListItem } from '../api';

export function Leaderboard() {
  const [params, setParams] = useSearchParams();
  const sort = (params.get('sort') as 'top' | 'new') || 'top';
  const tag = params.get('tag') || undefined;

  const [items, setItems] = useState<ProblemListItem[]>([]);
  const [tags, setTags] = useState<{ name: string; n: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([api.listProblems(sort, tag), api.listTags()])
      .then(([p, t]) => {
        setItems(p.items);
        setTags(t.items);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [sort, tag]);

  return (
    <div className="page">
      <header className="page-header">
        <h1>Top problems</h1>
        <div className="sort-toggle">
          <button
            className={sort === 'top' ? 'on' : ''}
            onClick={() => setParams({ sort: 'top', ...(tag ? { tag } : {}) })}
          >
            Top
          </button>
          <button
            className={sort === 'new' ? 'on' : ''}
            onClick={() => setParams({ sort: 'new', ...(tag ? { tag } : {}) })}
          >
            New
          </button>
        </div>
      </header>

      <div className="tag-filter">
        <button className={!tag ? 'on' : ''} onClick={() => setParams({ sort })}>
          all
        </button>
        {tags.map((t) => (
          <button
            key={t.name}
            className={tag === t.name ? 'on' : ''}
            onClick={() => setParams({ sort, tag: t.name })}
          >
            #{t.name} <span className="tag-count">{t.n}</span>
          </button>
        ))}
      </div>

      {loading && <p>Loading…</p>}
      {error && <p className="error">{error}</p>}

      <ol className="ranking">
        {items.map((p, i) => (
          <li key={p.id}>
            <span className="rank">{i + 1}</span>
            <div className="row-main">
              <Link to={`/p/${p.id}`} className="title">
                {p.title}
              </Link>
              <div className="meta">
                {p.difficulty != null && <span className="diff">⚙ d{p.difficulty}</span>}
                {p.tags.map((t) => (
                  <span key={t} className="tag">
                    #{t}
                  </span>
                ))}
              </div>
            </div>
            <div className="row-score">
              <span className="score">{p.score}</span>
              <span className="updown">
                ▲{p.upvotes} ▼{p.downvotes}
              </span>
            </div>
          </li>
        ))}
        {!loading && !items.length && <li className="empty">No problems yet — upload one!</li>}
      </ol>
    </div>
  );
}
