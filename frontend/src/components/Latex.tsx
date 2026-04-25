import { useEffect, useRef } from 'react';
import katex from 'katex';

// Render a LaTeX-bearing string. We support inline ($...$, \(...\)) and
// display ($$...$$, \[...\]) math, with the surrounding text rendered as plain.
// This is intentionally minimal: olympiad problems are ~paragraph-sized and
// don't need a full LaTeX pipeline.
export function Latex({ source }: { source: string | null | undefined }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    ref.current.innerHTML = '';
    if (!source) return;

    for (const seg of splitMath(source)) {
      if (seg.kind === 'text') {
        const span = document.createElement('span');
        span.textContent = seg.value;
        span.style.whiteSpace = 'pre-wrap';
        ref.current.appendChild(span);
      } else {
        const wrapper = document.createElement(seg.kind === 'display' ? 'div' : 'span');
        try {
          katex.render(seg.value, wrapper, {
            throwOnError: false,
            displayMode: seg.kind === 'display',
            strict: 'ignore',
          });
        } catch {
          wrapper.textContent = seg.value;
        }
        ref.current.appendChild(wrapper);
      }
    }
  }, [source]);

  return <div ref={ref} className="latex" />;
}

type Seg = { kind: 'text' | 'inline' | 'display'; value: string };

const DELIMS: Array<{ open: string; close: string; display: boolean }> = [
  { open: '$$', close: '$$', display: true },
  { open: '\\[', close: '\\]', display: true },
  { open: '\\(', close: '\\)', display: false },
  { open: '$', close: '$', display: false },
];

function splitMath(input: string): Seg[] {
  // Normalize \par to double newline; KaTeX doesn't render \par.
  const src = input.replace(/\\par\b/g, '\n\n');

  const out: Seg[] = [];
  let i = 0;
  let textStart = 0;

  while (i < src.length) {
    if (src[i] === '\\' && (src[i + 1] === '$' || src[i + 1] === '\\')) {
      i += 2;
      continue;
    }
    const matched = DELIMS.find((d) => src.startsWith(d.open, i));
    if (!matched) {
      i += 1;
      continue;
    }
    const bodyStart = i + matched.open.length;
    const closeIdx = findClose(src, matched.close, bodyStart);
    if (closeIdx === -1) {
      // No closing delim — treat the rest as plain text.
      i += 1;
      continue;
    }
    if (i > textStart) out.push({ kind: 'text', value: src.slice(textStart, i) });
    out.push({
      kind: matched.display ? 'display' : 'inline',
      value: src.slice(bodyStart, closeIdx),
    });
    i = closeIdx + matched.close.length;
    textStart = i;
  }

  if (textStart < src.length) out.push({ kind: 'text', value: src.slice(textStart) });
  return out;
}

function findClose(s: string, close: string, from: number): number {
  let i = from;
  while (i < s.length) {
    if (s[i] === '\\') {
      i += 2;
      continue;
    }
    if (s.startsWith(close, i)) return i;
    i += 1;
  }
  return -1;
}
