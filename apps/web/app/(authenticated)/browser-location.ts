import type { LocationSubmission } from '@questera/contracts';

export function getBrowserLocation(): Promise<LocationSubmission['location']> {
  if (!window.isSecureContext || !navigator.geolocation) {
    return Promise.reject(new Error('Location is unavailable here. Open Questera over HTTPS in a browser that supports location.'));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => resolve({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyMeters: coords.accuracy,
        capturedAt: timestamp,
      }),
      ({ code }) => reject(new Error(code === 1
        ? 'Allow location access in your browser settings and try again.'
        : code === 3
          ? 'Location took too long. Move to an open area and try again.'
          : 'Your device could not get a location. Check that location services are on and try again.')),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    );
  });
}
