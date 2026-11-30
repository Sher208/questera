'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const InstallContext = createContext<{
  canInstall: boolean;
  installed: boolean;
  installing: boolean;
  failed: boolean;
  install: () => Promise<void>;
} | null>(null);

export function usePwaInstall() {
  const value = useContext(InstallContext);
  if (!value) throw new Error('Installation controls require PwaProvider.');
  return value;
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)');
    function updateDisplayMode() {
      setInstalled(displayMode.matches);
    }
    function onPrompt(event: Event) {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
      setFailed(false);
    }
    function onInstalled() {
      setInstalled(true);
      setPrompt(null);
    }
    updateDisplayMode();
    displayMode.addEventListener('change', updateDisplayMode);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);

    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => {
          // A blocked worker must not prevent connected gameplay.
          console.warn('Questera could not prepare its reconnect page. Reload when connected to retry.');
        });
    }

    return () => {
      displayMode.removeEventListener('change', updateDisplayMode);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!prompt || installing) return;
    setInstalling(true);
    setFailed(false);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      setFailed(true);
    } finally {
      setPrompt(null);
      setInstalling(false);
    }
  }

  return (
    <InstallContext.Provider value={{ canInstall: prompt !== null, installed, installing, failed, install }}>
      {children}
    </InstallContext.Provider>
  );
}
