import { useState } from 'react';
import { Latex } from './Latex';

export function LatexEditor({
  value,
  onChange,
  rows = 8,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  const [showPreview, setShowPreview] = useState(true);
  return (
    <div className="latex-editor">
      <textarea
        value={value}
        rows={rows}
        placeholder={placeholder ?? 'Type LaTeX. Inline: $a^2+b^2=c^2$, display: $$\\int_0^1 x\\,dx$$'}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="latex-editor-toolbar">
        <label>
          <input
            type="checkbox"
            checked={showPreview}
            onChange={(e) => setShowPreview(e.target.checked)}
          />{' '}
          preview
        </label>
      </div>
      {showPreview && (
        <div className="latex-preview">
          <Latex source={value} />
        </div>
      )}
    </div>
  );
}
