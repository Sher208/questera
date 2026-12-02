import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Challenge } from '@questera/contracts';

import { authFailed, bengaluru, loadMaps, mapAuthEvent, mapPoint, type MapView, type Point, type Circle } from '../google-maps';

export function CheckpointMap({ apiKey, checkpoint, select }: {
  apiKey: string;
  checkpoint: NonNullable<Challenge['checkpoint']>;
  select: (point: { latitude: number; longitude: number }) => void;
}) {
  const { latitude, longitude, radiusMeters } = checkpoint;
  const element = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<{ map: MapView; circle: Circle }>();
  const [failed, setFailed] = useState(false);
  const onSelect = useEffectEvent(({ lat, lng }: Point) => select({ latitude: lat, longitude: lng }));
  const getCenter = useEffectEvent(() => mapPoint(latitude, longitude) ?? bengaluru);

  useEffect(() => {
    const container = element.current;
    if (!container) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    function fail() {
      if (active) setFailed(true);
    }
    window.addEventListener(mapAuthEvent, fail);
    void loadMaps(apiKey).then(({ Map, Circle }) => {
      if (!active) return;
      if (authFailed) return fail();
      const map = new Map(container, { center: getCenter(), zoom: 16, clickableIcons: false, streetViewControl: false });
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim();
      const circle = new Circle({ clickable: false, strokeColor: accent, fillColor: accent, fillOpacity: 0.2 });
      const listener = map.addListener('click', ({ latLng }) => {
        if (latLng) onSelect(latLng.toJSON());
      });
      cleanup = () => {
        listener.remove();
        circle.setMap(null);
      };
      setView({ map, circle });
    }).catch(fail);
    return () => {
      active = false;
      window.removeEventListener(mapAuthEvent, fail);
      cleanup?.();
    };
  }, [apiKey]);

  useEffect(() => {
    const point = mapPoint(latitude, longitude);
    if (point) view?.map.panTo(point);
  }, [view, latitude, longitude]);

  useEffect(() => {
    if (!view) return;
    const point = mapPoint(latitude, longitude);
    if (!point || radiusMeters === undefined || radiusMeters < 1 || radiusMeters > 1000) {
      view.circle.setMap(null);
      return;
    }
    view.circle.setCenter(point);
    view.circle.setRadius(radiusMeters);
    view.circle.setMap(view.map);
  }, [view, latitude, longitude, radiusMeters]);

  return (
    <div className="grid min-w-0 gap-2">
      {failed
        ? <p role="status">Google Maps is unavailable. Enter coordinates below or use your location.</p>
        : <p role="status">{view ? 'Tap the map to set the checkpoint.' : 'Loading Google Maps…'}</p>}
      <div ref={element} hidden={failed} className="h-72 w-full rounded-xl border border-line" aria-label="Checkpoint map" />
    </div>
  );
}
