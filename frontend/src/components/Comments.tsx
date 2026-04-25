import { useEffect, useState } from 'react';
import { api, CommentRow, getHandle } from '../api';
import { Latex } from './Latex';

export function Comments({
  problemId,
  target,
}: {
  problemId: number;
  target: 'problem' | 'solution';
}) {
  const [items, setItems] = useState<CommentRow[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await api.listComments(problemId, target);
    setItems(r.items);
  }
  useEffect(() => {
    load().catch(console.error);
  }, [problemId, target]);

  async function submit() {
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    try {
      await api.addComment(problemId, target, body, getHandle() || undefined);
      setText('');
      await load();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="comments">
      <h3>Comments on the {target}</h3>
      <div className="comment-input">
        <textarea
          rows={3}
          placeholder="Write a comment. LaTeX OK: $...$ or $$...$$"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button onClick={submit} disabled={busy || !text.trim()}>
          Post
        </button>
      </div>
      {text.trim() && (
        <div className="comment-preview">
          <em>preview:</em>
          <Latex source={text} />
        </div>
      )}
      <ul className="comment-list">
        {items.map((c) => (
          <li key={c.id}>
            <header>
              <span className="author">{c.author || 'anon'}</span>
              <time>{new Date(c.created_at * 1000).toLocaleString()}</time>
            </header>
            <Latex source={c.body} />
          </li>
        ))}
        {!items.length && <li className="empty">No comments yet.</li>}
      </ul>
    </section>
  );
}
