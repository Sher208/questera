import type { Standings } from '@questera/contracts';
import { EmptyState, SectionPanel } from './page-ui';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

export function formatSessionDate(value: string) {
  return date.format(new Date(value)) + ' IST';
}

function elapsed(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours ? `${hours}h` : '', `${minutes}m`, `${seconds % 60}.${String(ms % 1000).padStart(3, '0')}s`].filter(Boolean).join(' ');
}

export function StandingsPanel({ standings, viewerRunId }: { standings: Standings; viewerRunId?: string | null }) {
  const final = standings.state === 'FINAL';
  return (
    <SectionPanel title={final ? 'Final standings' : 'Provisional standings'}>
      {!final && (
        <p className="px-4 pt-3 text-sm text-muted sm:px-5">
          Results finalize at <time dateTime={standings.reviewEndsAt}>{formatSessionDate(standings.reviewEndsAt)}</time>.
        </p>
      )}
      {standings.entries.length === 0 ? <EmptyState>No entries have started.</EmptyState> : (
        <table className="w-full table-fixed text-sm">
          <thead className="text-left text-muted">
            <tr className="border-b border-line">
              <th scope="col" className="w-16 py-3 ps-4 font-medium">Rank</th>
              <th scope="col" className="py-3 pr-2 font-medium">Entry</th>
              <th scope="col" className="w-14 py-3 text-right font-medium">Points</th>
              <th scope="col" className="w-28 py-3 pe-4 text-right font-medium sm:w-36">Finish time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {standings.entries.map(entry => (
              <tr key={entry.id} className={entry.id === viewerRunId ? 'bg-blush' : undefined}>
                <td className="py-3 ps-4 tabular-nums">{entry.rank}</td>
                <th scope="row" className="py-3 pr-2 text-left wrap-break-word font-semibold">
                  {entry.name}
                  {entry.id === viewerRunId && <span className="block text-xs font-normal text-muted">Your entry</span>}
                </th>
                <td className="py-3 text-right tabular-nums">{entry.points}</td>
                <td className="py-3 pe-4 text-right wrap-break-word tabular-nums">
                  {entry.elapsedMs === null ? '—' : elapsed(entry.elapsedMs)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SectionPanel>
  );
}
