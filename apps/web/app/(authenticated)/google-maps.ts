export type Point = { lat: number; lng: number };
export type MapView = {
  addListener(event: 'click', listener: (event: { latLng: { toJSON(): Point } | null }) => void): { remove(): void };
  addListener(event: 'tilesloaded' | 'mapcapabilities_changed', listener: () => void): { remove(): void };
  getMapCapabilities(): { isAdvancedMarkersAvailable?: boolean };
  panTo(point: Point): void;
};
export type Circle = {
  setMap(map: MapView | null): void;
  setCenter(point: Point): void;
  setRadius(radius: number): void;
};
type Maps = {
  Map: new (element: HTMLElement, options: { center: Point; zoom: number; clickableIcons: boolean; streetViewControl: boolean; mapId?: string; mapTypeControl?: boolean }) => MapView;
  Circle: new (options: { clickable: boolean; strokeColor: string; fillColor: string; fillOpacity: number }) => Circle;
};
export type MapMarker = HTMLElement & { map: MapView | null; position: Point; title: string; zIndex: number };
type Markers = {
  AdvancedMarkerElement: new (options: { map: MapView; position: Point; title: string; gmpClickable: boolean }) => MapMarker;
};

type MapsWindow = Window & {
  google?: { maps: { importLibrary(name: 'maps'): Promise<Maps>; importLibrary(name: 'marker'): Promise<Markers> } };
  questeraMapsReady?: () => void;
  gm_authFailure?: () => void;
};

let mapsPromise: Promise<Maps> | undefined;
export let authFailed = false;
export const mapAuthEvent = 'questera-maps-auth-failed';
export const bengaluru = { lat: 12.9716, lng: 77.5946 };

export function loadMaps(apiKey: string) {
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

export async function loadMarkers(apiKey: string) {
  await loadMaps(apiKey);
  const maps = (window as MapsWindow).google?.maps;
  if (!maps || authFailed) throw new Error('Google Maps is unavailable.');
  return maps.importLibrary('marker');
}

export function mapPoint(latitude?: number, longitude?: number) {
  if (latitude === undefined || longitude === undefined || !(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)) return null;
  return { lat: latitude, lng: longitude };
}
