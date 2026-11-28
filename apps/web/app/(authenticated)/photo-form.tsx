'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export function PhotoForm({ path, reference = false }: { path: string; reference?: boolean }) {
  const router = useRouter();
  const [selection, setSelection] = useState<{ file: File; id: string; url: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => () => {
    if (selection) URL.revokeObjectURL(selection.url);
  }, [selection]);

  function upload() {
    if (!selection || progress !== null || submitted) return;
    const request = new XMLHttpRequest();
    request.open('POST', `/game/${path}${reference ? '' : `/${selection.id}`}`);
    request.timeout = 30000;
    request.setRequestHeader('Content-Type', selection.file.type);
    request.upload.onprogress = event => {
      if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100));
    };
    function fail() {
      setProgress(null);
      setMessage('The upload could not be confirmed. Try submitting the same photo again.');
    }
    request.onerror = fail;
    request.ontimeout = fail;
    request.onload = () => {
      setProgress(null);
      if (request.status >= 200 && request.status < 300) {
        setSubmitted(!reference);
        if (reference) setSelection(null);
        setMessage(reference ? 'Reference saved.' : 'Photo submitted.');
        router.refresh();
        return;
      }
      try {
        const result = JSON.parse(request.responseText);
        setMessage(typeof result.message === 'string' ? result.message : 'The photo could not be accepted.');
      } catch {
        fail();
      }
    };
    setMessage('');
    setProgress(0);
    request.send(selection.file);
  }

  return (
    <form className="grid gap-3" onSubmit={event => { event.preventDefault(); upload(); }}>
      <label className="grid gap-2">
        {selection ? 'Retake or replace photo' : 'Take or choose a photo'}
        <input className="form-field" type="file" accept="image/jpeg,image/png,image/webp" capture="environment"
          disabled={progress !== null || submitted}
          onChange={event => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
              setSelection(null);
              setMessage('Choose a JPEG, PNG or WebP image up to 8 MB.');
              return;
            }
            setSelection({ file, id: crypto.randomUUID(), url: URL.createObjectURL(file) });
            setMessage('');
          }} />
      </label>
      {selection && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={selection.url} alt="Selected evidence" className="max-h-72 rounded-lg object-contain" />
      )}
      {progress !== null && <progress className="hunt-progress" aria-label="Photo upload progress" max={100} value={progress} />}
      {message && <p role="status">{message}</p>}
      <button className="button" disabled={!selection || progress !== null || submitted}>{reference ? 'Save reference photo' : 'Submit photo'}</button>
    </form>
  );
}
