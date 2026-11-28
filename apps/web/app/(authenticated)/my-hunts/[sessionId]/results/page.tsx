import type { Standings } from '@questera/contracts';
import { notFound } from 'next/navigation';
import { gameRequest } from '../../../game-api';
import { BackLink, PageHeading, SectionPanel } from '../../../page-ui';
import { formatSessionDate, StandingsPanel } from '../../../standings';

export default async function HuntResults({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const response = await gameRequest(`sessions/${encodeURIComponent(sessionId)}/results`);
  if (response.status === 400 || response.status === 404) notFound();
  if (!response.ok) throw new Error('Unable to load standings.');
  const { title, reviewEndsAt, standings, viewerRunId }: {
    title: string; reviewEndsAt: string; standings: Standings | null; viewerRunId: string | null;
  } = await response.json();
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/my-hunts">My Hunts</BackLink>
      <PageHeading title={title} description="Fastest finish" />
      {standings ? <StandingsPanel standings={standings} viewerRunId={viewerRunId} /> : (
        <SectionPanel title="Standings pending">
          <p className="section-body text-muted">
            Standings will be available at <time dateTime={reviewEndsAt}>{formatSessionDate(reviewEndsAt)}</time>.
          </p>
        </SectionPanel>
      )}
    </div>
  );
}
