import { useMemo } from 'react';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const escape = (s) => s.replace(/[&<>]/g, (c) => ESC[c]);

/** Tiny dependency-free JSON syntax highlighter (keys, strings, numbers, booleans, null). */
export function highlightJson(value) {
  const json = escape(JSON.stringify(value, null, 2) ?? 'null');
  return json.replace(
    /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false)\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
    (m) => {
      let cls = 'text-amber-300'; // number
      if (m.startsWith('"')) cls = m.endsWith(':') ? 'text-sky-300' : 'text-emerald-300';
      else if (m === 'true' || m === 'false') cls = 'text-fuchsia-300';
      else if (m === 'null') cls = 'text-rose-400 font-semibold';
      return `<span class="${cls}">${m}</span>`;
    },
  );
}

export default function JsonView({ value }) {
  const html = useMemo(() => highlightJson(value), [value]);
  return (
    <pre
      className="max-h-80 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11.5px] leading-relaxed text-slate-300"
      data-testid="json-view"
      // Safe: input is escaped before tokens are wrapped.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
