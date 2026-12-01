'use client';

import type { AdventureStop } from '@questera/contracts';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { authFailed, bengaluru, loadMaps, loadMarkers, mapAuthEvent, mapPoint, type MapMarker, type MapView, type Point } from './google-maps';

export type MapConfig = { apiKey?: string; mapId?: string };

export function RouteMap({ config, stops, selectedId, animatedId, select, place }: {
  config: MapConfig;
  stops: AdventureStop[];
  selectedId?: string;
  animatedId?: string;
  select: (id: string) => void;
  place?: (point: Point) => void;
}) {
  const { apiKey, mapId } = config;
  const container = useRef<HTMLDivElement>(null);
  const markers = useRef(new Map<string, { marker: MapMarker; pin: HTMLElement; remove: () => void }>());
  const [view, setView] = useState<{
    map: MapView;
    AdvancedMarkerElement: Awaited<ReturnType<typeof loadMarkers>>['AdvancedMarkerElement'];
  }>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const selected = stops.find(stop => stop.id === selectedId);
  const center = mapPoint(selected?.latitude, selected?.longitude) ??
    stops.map(stop => mapPoint(stop.latitude, stop.longitude)).find(point => point !== null) ?? bengaluru;
  const { lat, lng } = center;
  const currentCenter = useEffectEvent(() => center);
  const onSelect = useEffectEvent((id: string) => select(id));
  const canPlace = Boolean(place);
  const onPlace = useEffectEvent((point: Point) => place?.(point));

  useEffect(() => {
    const element = container.current;
    if (!apiKey || !mapId || !element) return;
    const activeMarkers = markers.current;
    let active = true;
    const listeners: { remove(): void }[] = [];
    function fail() {
      if (active) setStatus('failed');
    }
    const timeout = window.setTimeout(fail, 15_000);
    window.addEventListener(mapAuthEvent, fail);
    void Promise.all([loadMaps(apiKey), loadMarkers(apiKey)]).then(([maps, markerLibrary]) => {
      if (!active) return;
      if (authFailed) return fail();
      const map = new maps.Map(element, {
        center: currentCenter(), zoom: 16, clickableIcons: false, streetViewControl: false, mapId, mapTypeControl: false,
      });
      listeners.push(
        map.addListener('tilesloaded', () => {
          window.clearTimeout(timeout);
          if (map.getMapCapabilities().isAdvancedMarkersAvailable !== true) fail();
          else setStatus(previous => previous === 'failed' ? previous : 'ready');
        }),
        map.addListener('mapcapabilities_changed', () => {
          if (map.getMapCapabilities().isAdvancedMarkersAvailable === false) fail();
        }),
      );
      if (canPlace) listeners.push(map.addListener('click', ({ latLng }) => {
        if (latLng) onPlace(latLng.toJSON());
      }));
      setView({ map, AdvancedMarkerElement: markerLibrary.AdvancedMarkerElement });
    }).catch(fail);
    return () => {
      active = false;
      window.clearTimeout(timeout);
      window.removeEventListener(mapAuthEvent, fail);
      listeners.forEach(listener => listener.remove());
      activeMarkers.forEach(marker => marker.remove());
      activeMarkers.clear();
    };
  }, [apiKey, mapId, canPlace]);

  useEffect(() => {
    view?.map.panTo({ lat, lng });
  }, [view, lat, lng]);

  useEffect(() => {
    if (!view) return;
    const active = markers.current;
    const placed = new Set<string>();
    stops.forEach((stop, index) => {
      const position = mapPoint(stop.latitude, stop.longitude);
      if (!position) return;
      placed.add(stop.id);
      const title = `Stop ${index + 1}. ${stop.title || 'Untitled stop'}`;
      let entry = active.get(stop.id);
      if (!entry) {
        const { map, AdvancedMarkerElement } = view;
        const marker = new AdvancedMarkerElement({ map, position, title, gmpClickable: true });
        const pin = document.createElement('span');
        pin.setAttribute('aria-hidden', 'true');
        const click = () => onSelect(stop.id);
        marker.append(pin);
        marker.addEventListener('gmp-click', click);
        entry = { marker, pin, remove() { marker.removeEventListener('gmp-click', click); marker.map = null; } };
        active.set(stop.id, entry);
      }
      const { marker, pin } = entry;
      const selected = stop.id === selectedId;
      marker.position = position;
      marker.title = title;
      marker.zIndex = selected ? 2 : 1;
      pin.className = 'adventure-pin';
      pin.dataset.selected = String(selected);
      pin.dataset.revealed = String(stop.id === animatedId);
      pin.textContent = String(index + 1);
    });
    active.forEach((entry, id) => {
      if (placed.has(id)) return;
      entry.remove();
      active.delete(id);
    });
  }, [view, stops, selectedId, animatedId]);

  const unavailable = !apiKey || !mapId || status === 'failed';
  return <div className="grid min-w-0 content-start gap-2">
    <div ref={container} hidden={unavailable} aria-label="Route map" role="region"
      className="h-72 w-full rounded-xl border border-line bg-surface sm:h-96" />
    {unavailable ? <p role="status" className="hunt-feedback">{canPlace
      ? 'Google Maps is unavailable. Enter coordinates for the selected stop.'
      : 'Google Maps is unavailable. Use the stop list to continue.'}</p>
      : status === 'loading' ? <p role="status" className="text-sm text-muted">Loading Google Maps…</p>
      : canPlace && <p className="text-sm text-muted">Tap the map to place the pin for the selected stop.</p>}
  </div>;
}
