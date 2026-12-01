'use client';

import type { RevealedStop, RunChallengeLink } from '@questera/contracts';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { RouteMap, type MapConfig } from './route-map';

export function MapAdventure({ config, stops, clue, requested, runId, selectChallenge, children }: {
  config: MapConfig;
  stops: RevealedStop[];
  clue?: { id: string; stopId?: string };
  requested?: string;
  runId?: string;
  selectChallenge?: (id: string) => void;
  children?: ReactNode;
}) {
  const newest = stops.at(-1);
  const requestedStop = clue?.id === requested ? clue?.stopId : undefined;
  const [knownId, setKnownId] = useState(newest?.id);
  const [knownRequest, setKnownRequest] = useState(requested);
  const [selectedId, setSelectedId] = useState(requestedStop);
  const [openStop, setOpenStop] = useState(requestedStop);
  const [reveal, setReveal] = useState<RevealedStop>();
  const mapStart = useRef<HTMLDivElement>(null);
  const stopPanelId = useId();
  const cluePanelId = useId();
  if (newest && newest.id !== knownId) {
    setKnownId(newest.id);
    if (knownId) setReveal(newest);
    if (newest.unlockedByYou || selectedId === knownId) setSelectedId(undefined);
    if (newest.unlockedByYou || openStop === knownId) setOpenStop(undefined);
  }
  if (requested !== knownRequest) {
    setKnownRequest(requested);
    if (requestedStop) {
      setSelectedId(requestedStop);
      setOpenStop(requestedStop);
    }
  }

  useEffect(() => {
    if (runId && reveal?.unlockedByYou) mapStart.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [reveal, runId]);

  const stop = stops.find(item => item.id === selectedId) ?? newest;
  if (!stop) return <p className="hunt-feedback">Add a route stop to preview the adventure.</p>;
  const StopHeading = runId ? 'h2' : 'h4';
  const available = stop.challenges.filter(item => item.status !== 'COMPLETED');
  const next = available.find(item => item.id === clue?.id) ?? available.find(item => !item.optional) ?? available[0];
  const clueVisible = openStop === stop.id && clue?.stopId === stop.id;
  const announcement = reveal && (runId && !reveal.unlockedByYou
    ? `A teammate unlocked a new stop. ${reveal.title}.`
    : `New stop unlocked. ${reveal.title}.`);

  function select(id: string) {
    setSelectedId(id);
    if (id !== stop?.id) setOpenStop(undefined);
  }

  function open(item: RunChallengeLink) {
    setSelectedId(stop?.id);
    setOpenStop(stop?.id);
    selectChallenge?.(item.id);
  }

  function clueControl(item: RunChallengeLink, label: string, primary = false) {
    const className = primary ? 'button' : 'button-secondary min-h-11';
    if (runId && item.id !== clue?.id) return <Link className={className} scroll={false} onClick={() => open(item)}
      href={`/play/${runId}?challengeId=${item.id}`}>{label}</Link>;
    return <button type="button" className={className} aria-controls={cluePanelId} aria-expanded={clueVisible && item.id === clue?.id}
      onClick={() => open(item)}>{label}</button>;
  }

  const pin = stop.latitude !== undefined && stop.longitude !== undefined
    ? new URLSearchParams({ api: '1', destination: `${stop.latitude},${stop.longitude}`, travelmode: 'walking' })
    : null;
  return <div ref={mapStart} className="grid scroll-mt-4 gap-4">
    <p aria-live="polite" aria-atomic="true" className="sr-only">{announcement}</p>
    <div className="adventure-layout">
      <RouteMap config={config} stops={stops} selectedId={stop.id} animatedId={reveal?.id} select={select} />
      <section aria-label="Revealed stops" className="grid content-start gap-4 rounded-card border border-line bg-surface p-4">
        <ol className="grid gap-1">
          {stops.map(item => <li key={item.id}>
            <button className="adventure-stop-button" type="button" aria-controls={stopPanelId} aria-pressed={item.id === stop.id}
              onClick={() => select(item.id)}>
              <span className="min-w-0 wrap-break-word">{item.number}. {item.title || 'Untitled stop'}</span>
              <span className="shrink-0 text-xs font-normal">{item.completed ? 'Verified' : 'Current stop'}</span>
            </button>
          </li>)}
        </ol>
        <div id={stopPanelId} className="grid gap-3 border-t border-line pt-4">
          <StopHeading className="font-semibold wrap-break-word">{stop.title || 'Untitled stop'}</StopHeading>
          {stop.arrivalNote && <p className="whitespace-pre-wrap wrap-break-word">{stop.arrivalNote}</p>}
          <div className="flex flex-wrap gap-2">
            {next && clueControl(next, 'Open clue', true)}
            {pin && <a className="button-secondary" href={`https://www.google.com/maps/dir/?${pin}`} target="_blank"
              rel="noopener noreferrer" aria-label="Walking directions in Google Maps (opens in a new tab)">Walking directions</a>}
          </div>
          {stop.challenges.length > 0 && <ul aria-label="Stop challenges" className="grid gap-2">
            {stop.challenges.map(item => <li key={item.id} className="grid justify-items-start gap-1 text-sm">
              {item.id === next?.id || item.status === 'COMPLETED'
                ? <span className="wrap-break-word">{item.title || 'Untitled challenge'}</span>
                : clueControl(item, item.title || 'Untitled challenge')}
              <span className="text-xs text-muted">{item.status === 'COMPLETED' ? 'Verified' : item.status === 'PENDING_REVIEW'
                ? 'In review' : item.optional ? 'Optional' : 'Required'}</span>
            </li>)}
          </ul>}
        </div>
      </section>
    </div>
    <div id={cluePanelId} hidden={!clueVisible}>{clueVisible && children}</div>
  </div>;
}
