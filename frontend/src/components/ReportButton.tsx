import { useState } from 'react';
import { api, getHandle } from '../api';

export function ReportButton({
  problemId,
  target,
}: {
  problemId: number;
  target: 'problem' | 'solution' | 'tag';
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    const r = reason.trim();
    if (!r) return;
    setBusy(true);
    try {
      await api.report(problemId, target, r, getHandle() || undefined);
      setOpen(false);
      setReason('');
      alert('Thanks — report submitted.');
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button className="report-btn" onClick={() => setOpen(true)} title={`Report this ${target}`}>
        ⚠ report
      </button>
    );
  }
  return (
    <div className="report-dialog">
      <textarea
        rows={3}
        placeholder={`Describe what's wrong with this ${target} (typo, wrong solution, broken LaTeX, etc.)`}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <div>
        <button onClick={submit} disabled={busy || !reason.trim()}>
          Submit
        </button>
        <button
          onClick={() => {
            setOpen(false);
            setReason('');
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
