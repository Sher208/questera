'use client';

import { Download } from 'lucide-react';
import { usePwaInstall } from '../../pwa-provider';

export function InstallApp() {
  const { canInstall, installed, installing, failed, install } = usePwaInstall();

  return (
    <section className="panel mt-6" aria-labelledby="install-heading">
      <h2 id="install-heading" className="text-lg font-semibold">Questera on your home screen</h2>
      {installed ? (
        <p className="mt-2 text-sm text-muted">Questera is installed on this device.</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">Keep your hunts within reach by installing Questera from your browser.</p>
          {canInstall ? (
            <button type="button" className="button mt-4" disabled={installing} onClick={() => void install()}>
              <Download aria-hidden="true" className="size-4" />{installing ? 'Opening installation…' : 'Install Questera'}
            </button>
          ) : (
            <p className="mt-3 text-sm text-muted">In Chrome or Edge, open the browser menu and choose Install Questera or Add to home screen when available. On iPhone or iPad, use Safari’s Share menu, then Add to Home Screen.</p>
          )}
          {failed && <p role="alert" className="mt-3 text-sm text-danger">Installation could not open. Try your browser’s install menu.</p>}
        </>
      )}
      <p className="mt-3 text-sm text-muted">Hunts need an internet connection to load clues, send answers and photos, check locations, and receive live decisions.</p>
    </section>
  );
}
