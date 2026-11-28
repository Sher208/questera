'use client';

import { useRef, useState } from 'react';

export function CopyCode({ label, value }: { label: string; value: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(`${label} copied.`);
    } catch {
      input.current?.focus();
      input.current?.select();
      setFeedback('Selected. Copy it from the field.');
    }
  }

  return (
    <div className="grid min-w-0 gap-2">
      <label className="grid min-w-0 gap-1.5 text-sm font-medium">{label}
        <input ref={input} className="form-field w-full min-w-0 font-mono text-base" value={value}
          readOnly onFocus={event => event.currentTarget.select()} />
      </label>
      <button type="button" className="button-secondary justify-self-start" onClick={copy}>Copy {label.toLowerCase()}</button>
      <span role="status" className="text-sm text-muted empty:hidden">{feedback}</span>
    </div>
  );
}
