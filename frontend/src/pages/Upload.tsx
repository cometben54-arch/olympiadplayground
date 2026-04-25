import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, AiPreview, getHandle, setHandle } from '../api';
import { LatexEditor } from '../components/LatexEditor';
import { Latex } from '../components/Latex';

type Mode = 'file' | 'paste' | 'manual';

export function Upload() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('file');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [handle, setHandleState] = useState(getHandle());

  // file / paste mode
  const [file, setFile] = useState<File | null>(null);
  const [tex, setTex] = useState('');
  const [preview, setPreview] = useState<AiPreview | null>(null);

  // manual mode
  const [m, setM] = useState({
    title: '',
    statement_tex: '',
    solution_tex: '',
    difficulty: 5,
    source: '',
    tags: '',
  });

  function persistHandle(h: string) {
    setHandleState(h);
    setHandle(h);
  }

  async function runPreview() {
    setError(null);
    setBusy(true);
    try {
      const content = mode === 'file' ? (file ? await file.text() : '') : tex;
      if (!content.trim()) throw new Error('Add some LaTeX content first');
      const r = await api.preview(content);
      setPreview(r.parsed);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitAi() {
    setError(null);
    setBusy(true);
    try {
      const r = mode === 'file' && file
        ? await api.uploadTex(file, handle, true)
        : await api.uploadTexInline(tex, handle, true);
      if (r.id) navigate(`/p/${r.id}`);
      else setError('Upload accepted but no problem id returned');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitManual() {
    setError(null);
    setBusy(true);
    try {
      if (!m.title.trim() || !m.statement_tex.trim())
        throw new Error('Title and statement are required');
      const r = await api.createManual({
        title: m.title.trim(),
        statement_tex: m.statement_tex,
        solution_tex: m.solution_tex || undefined,
        difficulty: m.difficulty,
        source: m.source || undefined,
        tags: m.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        uploader: handle || undefined,
      });
      navigate(`/p/${r.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <Link to="/" className="back">
        ← back
      </Link>
      <h1>Upload a problem</h1>

      <label className="row">
        Display name (optional):
        <input
          type="text"
          value={handle}
          onChange={(e) => persistHandle(e.target.value)}
          placeholder="anon"
        />
      </label>

      <div className="mode-toggle">
        <button className={mode === 'file' ? 'on' : ''} onClick={() => setMode('file')}>
          .tex file
        </button>
        <button className={mode === 'paste' ? 'on' : ''} onClick={() => setMode('paste')}>
          paste LaTeX
        </button>
        <button className={mode === 'manual' ? 'on' : ''} onClick={() => setMode('manual')}>
          manual fields
        </button>
      </div>

      {mode === 'file' && (
        <div className="block">
          <input
            type="file"
            accept=".tex,text/x-tex,text/plain"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <p className="hint">Max 1 MB. AI will extract title, statement, solution, tags, difficulty.</p>
        </div>
      )}

      {mode === 'paste' && (
        <div className="block">
          <LatexEditor
            value={tex}
            onChange={setTex}
            rows={14}
            placeholder="Paste raw LaTeX. AI will structure it for you."
          />
        </div>
      )}

      {(mode === 'file' || mode === 'paste') && (
        <div className="actions">
          <button onClick={runPreview} disabled={busy}>
            {busy ? '…' : 'AI preview'}
          </button>
          <button onClick={submitAi} disabled={busy}>
            {busy ? '…' : 'Upload + create'}
          </button>
        </div>
      )}

      {preview && (
        <div className="block ai-preview">
          <h2>AI preview</h2>
          <p>
            <strong>Title:</strong> {preview.title}
          </p>
          <p>
            <strong>Difficulty:</strong> {preview.difficulty}/10
            {preview.source && <> · <em>{preview.source}</em></>}
          </p>
          <p>
            <strong>Tags:</strong> {preview.tags.map((t) => `#${t}`).join(' ')}
          </p>
          <h3>Statement</h3>
          <Latex source={preview.statement_tex} />
          {preview.solution_tex && (
            <>
              <h3>Solution</h3>
              <Latex source={preview.solution_tex} />
            </>
          )}
        </div>
      )}

      {mode === 'manual' && (
        <div className="block manual">
          <label className="row">
            Title:
            <input value={m.title} onChange={(e) => setM({ ...m, title: e.target.value })} />
          </label>
          <label className="row">
            Source (optional):
            <input value={m.source} onChange={(e) => setM({ ...m, source: e.target.value })} />
          </label>
          <label className="row">
            Difficulty (1–10):
            <input
              type="number"
              min={1}
              max={10}
              value={m.difficulty}
              onChange={(e) => setM({ ...m, difficulty: Number(e.target.value) })}
            />
          </label>
          <label className="row">
            Tags (comma separated):
            <input
              value={m.tags}
              onChange={(e) => setM({ ...m, tags: e.target.value })}
              placeholder="number-theory, combinatorics"
            />
          </label>
          <h3>Statement</h3>
          <LatexEditor
            value={m.statement_tex}
            onChange={(v) => setM({ ...m, statement_tex: v })}
            rows={10}
          />
          <h3>Solution (optional)</h3>
          <LatexEditor
            value={m.solution_tex}
            onChange={(v) => setM({ ...m, solution_tex: v })}
            rows={8}
          />
          <div className="actions">
            <button onClick={submitManual} disabled={busy}>
              {busy ? '…' : 'Create'}
            </button>
          </div>
        </div>
      )}

      {error && <p className="error">{error}</p>}
    </div>
  );
}
