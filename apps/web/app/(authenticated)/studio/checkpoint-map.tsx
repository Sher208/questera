import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Challenge } from '@questera/contracts';

type Point = { lat: number; lng: number };
type MapView = {
  addListener(event: 'click', listener: (event: { latLng: { toJSON(): Point } | null }) => void): { remove(): void };
  panTo(point: Point): void;
};
type Circle = {
  setMap(map: MapView | null): void;
  setCenter(point: Point): void;
  setRadius(radius: number): void;
};
type Maps = {
  Map: new (element: HTMLElement, options: { center: Point; zoom: number; clickableIcons: boolean; streetViewControl: boolean }) => MapView;
  Circle: new (options: { clickable: boolean; strokeColor: string; fillColor: string; fillOpacity: number }) => Circle;
};
type MapsWindow = Window & {
  google?: { maps: { importLibrary(name: 'maps'): Promise<Maps> } };
  questeraMapsReady?: () => void;
  gm_authFailure?: () => void;
};

let mapsPromise: Promise<Maps> | undefined;
let authFailed = false;
const mapAuthEvent = 'questera-maps-auth-failed';
const bengaluru = { lat: 12.9716, lng: 77.5946 };

function loadMaps(apiKey: string) {
  mapsPromise ??= new Promise((resolve, reject) => {
    const mapsWindow = window as MapsWindow;
    const script = document.createElement('script');
    const timeout = window.setTimeout(() => reject(new Error('Google Maps timed out.')), 15_000);
    mapsWindow.questeraMapsReady = () => {
      window.clearTimeout(timeout);
      const maps = mapsWindow.google?.maps;
      if (maps) void maps.importLibrary('maps').then(resolve, reject);
      else reject(new Error('Google Maps is unavailable.'));
    };
    mapsWindow.gm_authFailure = () => {
      authFailed = true;
      window.clearTimeout(timeout);
      reject(new Error('Google Maps could not authorize this site.'));
      window.dispatchEvent(new Event(mapAuthEvent));
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error('Google Maps could not load.'));
    };
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=quarterly&loading=async&callback=questeraMapsReady`;
    script.async = true;
    document.head.append(script);
  });
  return mapsPromise;
}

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
  const getCenter = useEffectEvent(() => checkpointPoint(latitude, longitude) ?? bengaluru);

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
    const point = checkpointPoint(latitude, longitude);
    if (point) view?.map.panTo(point);
  }, [view, latitude, longitude]);

  useEffect(() => {
    if (!view) return;
    const point = checkpointPoint(latitude, longitude);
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

function checkpointPoint(latitude?: number, longitude?: number) {
  if (latitude === undefined || longitude === undefined || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { lat: latitude, lng: longitude };
}
