import { useState } from 'react';
import type { Challenge } from '@questera/contracts';
import { getBrowserLocation } from '../browser-location';
import { CheckpointMap } from './checkpoint-map';

type Checkpoint = NonNullable<Challenge['checkpoint']>;

const fields = [
  { key: 'latitude', label: 'Private latitude', min: -90, max: 90 },
  { key: 'longitude', label: 'Private longitude', min: -180, max: 180 },
  { key: 'radiusMeters', label: 'Discovery radius (meters)', min: 1, max: 1000 },
  { key: 'maxAccuracyMeters', label: 'Maximum reported error (meters)', min: 1, max: 1000 },
] as const;

export function CheckpointEditor({ checkpoint = {}, mapsKey, change }: {
  checkpoint?: Checkpoint;
  mapsKey?: string;
  change: (patch: Checkpoint) => void;
}) {
  const [showMap, setShowMap] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState('');

  async function useLocation() {
    setLocating(true);
    setMessage('');
    try {
      const { latitude, longitude } = await getBrowserLocation();
      change({ latitude, longitude });
      setMessage('Checkpoint set to your current location.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not get your location.');
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="studio-fields">
      <div className="flex flex-wrap gap-2">
        {mapsKey && !showMap && <button type="button" className="button-secondary" onClick={() => setShowMap(true)}>Open Google Maps</button>}
        <button type="button" className="button-secondary" disabled={locating} onClick={useLocation}>
          {locating ? 'Finding location…' : 'Use my location'}
        </button>
      </div>
      {message && <p role="status" className="text-sm text-muted">{message}</p>}
      {mapsKey && showMap && <CheckpointMap apiKey={mapsKey} checkpoint={checkpoint} select={change} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(({ key, label, min, max }) => (
          <label key={key}>{label}
            <input className="form-field" type="number" step="any" min={min} max={max} value={checkpoint[key] ?? ''}
              onChange={(event) => {
                const value = event.target.valueAsNumber;
                change({ [key]: Number.isNaN(value) ? undefined : value });
              }} />
          </label>
        ))}
      </div>
    </div>
  );
}
