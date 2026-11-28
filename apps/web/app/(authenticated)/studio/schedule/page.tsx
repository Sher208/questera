import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { scheduleSessionSchema, type ScheduledSession } from '@questera/contracts';
import { gameRequest } from '../../game-api';
import { PageHeading, SectionPanel } from '../../page-ui';
import { loadStudio } from '../actions';
import { ScheduleForm, type ScheduleState } from './schedule-form';

function localDateTime(value: FormDataEntryValue | null) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? value + ':00+05:30' : '';
}

async function schedule(experienceId: string, _state: ScheduleState, form: FormData): Promise<ScheduleState> {
  'use server';
  const input = scheduleSessionSchema.safeParse({
    experienceId,
    startsAt: localDateTime(form.get('startsAt')),
    endsAt: localDateTime(form.get('endsAt')),
    visibility: form.get('visibility'),
    format: form.get('format'),
    competition: form.get('competition'),
    capacity: Number(form.get('capacity')),
    reviewMinutes: form.get('reviewMinutes') ? Number(form.get('reviewMinutes')) : NaN,
    allowLateEntry: form.has('allowLateEntry'),
  });
  if (!input.success) return { error: 'Check the dates, seat count and review period.' };
  const response = await gameRequest('sessions', input.data);
  if (!response.ok) {
    return { error: response.status === 400 ? 'Choose a future start and a closing time after it.' : 'The session could not be scheduled.' };
  }
  const { id, inviteCode }: ScheduledSession = await response.json();
  if (!inviteCode) redirect(`/live/${id}`);
  return { id, inviteCode };
}

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ experience?: string }> }) {
  const { experience } = await searchParams;
  const { experiences } = await loadStudio();
  const published = experiences.find(item => item.id === experience && item.publishedVersion > 0);
  if (!published) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/studio" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-accent">
        <span aria-hidden="true">←</span> Studio
      </Link>
      <PageHeading title="Schedule a hunt" description={published.draft.title} />
      <SectionPanel title="Session details">
        <ScheduleForm schedule={schedule.bind(null, published.id)} />
      </SectionPanel>
    </div>
  );
}
