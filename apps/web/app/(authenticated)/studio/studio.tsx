'use client';

import { coverUrlSchema, playerPreview, type Challenge, type ExperienceDraft, type StudioExperience, type StudioResponse } from '@questera/contracts';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition, type Ref, type SetStateAction } from 'react';
import type { saveStudio } from './actions';
import { Compass, Pencil, Share2 } from 'lucide-react';
import { PageHeading, StatusBadge } from '../page-ui';
import { TravelFeature } from '../../travel-feature';
import { ChallengeEditor } from './challenge-editor';

const steps = ['Basics', 'Location', 'Story', 'Challenges', 'Play details', 'Preview'];
const blank = (cityId: string): ExperienceDraft => ({
  cityId, title: '', description: '', coverUrl: '', category: '', neighborhood: '', meetingPoint: '',
  accessibility: '', safety: '', durationMinutes: 0, introduction: '', instructions: '', progression: 'SEQUENTIAL', challenges: [],
});

export function Studio({ cities, experiences, shareableSessions, save, mapsKey }: StudioResponse & { save: typeof saveStudio; mapsKey?: string }) {
  const [list, setList] = useState(experiences);
  const [selected, setSelected] = useState<StudioExperience>();
  const [draft, setDraft] = useState<ExperienceDraft>();
  const [step, setStep] = useState(0);
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const libraryHeading = useRef<HTMLHeadingElement>(null);
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<typeof libraryHeading | null>(null);
  const editing = Boolean(draft);

  useEffect(() => {
    focusTarget.current?.current?.focus();
    focusTarget.current = null;
  }, [editing, step]);

  const dirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(selected?.draft ?? blank(cities[0]?.id ?? '')));

  function open(experience?: StudioExperience) {
    focusTarget.current = editorHeading;
    setSelected(experience);
    setDraft(experience?.draft ?? blank(cities[0]?.id ?? ''));
    setStep(0);
    setErrors([]);
    setStatus('');
  }

  function close() {
    if (dirty && !window.confirm('Discard your unsaved changes?')) return;
    focusTarget.current = libraryHeading;
    setSelected(undefined);
    setDraft(undefined);
    setErrors([]);
    setStatus('');
  }

  function goToStep(index: number) {
    if (index === step) return;
    focusTarget.current = stepHeading;
    setStep(index);
  }

  function persist(publish: boolean) {
    if (!draft) return;
    setErrors([]);
    setStatus('');
    const baseline = selected && { id: selected.id, revision: selected.revision };
    startTransition(async () => {
      const result = await save({ draft, baseline, publish });
      if (!result.experience) {
        setErrors(result.errors ?? ['Studio could not save your draft. Try again.']);
        return;
      }
      const experience = result.experience;
      setSelected(experience);
      setDraft(experience.draft);
      setList((current) => [experience, ...current.filter(({ id }) => id !== experience.id)]);
      setStatus(publish ? `Version ${experience.publishedVersion} published.` : 'Draft saved.');
    });
  }

  function field(name: keyof Omit<ExperienceDraft, 'cityId' | 'durationMinutes' | 'challenges' | 'progression'>, label: string, maxLength: number, multiline = false) {
    if (!draft) return null;
    const props = {
      value: draft[name], maxLength,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setDraft({ ...draft, [name]: event.target.value }),
    };
    return <label>{label}{multiline ? <textarea className="form-field" rows={4} {...props} /> : <input className="form-field" type={name === 'coverUrl' ? 'url' : 'text'} {...props} />}</label>;
  }

  function changeChallenge(id: string, update: SetStateAction<Challenge>) {
    setDraft((current) => current && {
      ...current,
      challenges: current.challenges.map((challenge) => {
        if (challenge.id !== id) return challenge;
        return typeof update === 'function' ? update(challenge) : update;
      }),
    });
  }

  function moveChallenge(index: number, offset: number) {
    if (!draft) return;
    const challenges = [...draft.challenges];
    const [item] = challenges.splice(index, 1);
    challenges.splice(index + offset, 0, item);
    setDraft({ ...draft, challenges });
  }

  if (!draft) {
    return <ExperienceLibrary {...{ cities, list, shareableSessions, open }} headingRef={libraryHeading} />;
  }

  const version = selected?.publishedVersion;
  return (
    <div className="studio">
      <button type="button" className="back-link" disabled={pending} onClick={close}>
        Your experiences
      </button>
      <header className="page-heading">
        <h1 ref={editorHeading} tabIndex={-1}>{draft.title || 'Untitled experience'}</h1>
        <StatusBadge tone={version ? 'success' : 'neutral'}>{version ? `Published v${version}` : 'Draft'}</StatusBadge>
      </header>
      <div className="studio-workspace">
        <nav aria-label="Authoring steps" className="studio-steps">
          <ol>
            {steps.map((label, index) => (
              <li key={label}>
                <button type="button" disabled={pending} aria-current={index === step ? 'step' : undefined} onClick={() => goToStep(index)}>
                  {label}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <section className="section-panel" aria-labelledby="studio-current-step">
          <div className="studio-editor-body">
            <header className="studio-step-heading">
              <p>Step {step + 1} of {steps.length}</p>
              <h2 ref={stepHeading} id="studio-current-step" tabIndex={-1}>{steps[step]}</h2>
            </header>
            <fieldset className="studio-fields" disabled={pending} aria-label={steps[step]}>
              {step === 0 && <>
                {field('title', 'Experience title', 120)}
                {field('description', 'Description', 4000, true)}
                {field('coverUrl', 'Public cover image URL (HTTPS, optional)', 2048)}
              </>}
              {step === 1 && <>
                {field('category', 'Category', 80)}
                <label>City
                  <select className="form-field" value={draft.cityId} onChange={(event) => setDraft({ ...draft, cityId: event.target.value })}>
                    {!cities.some(({ id }) => id === draft.cityId) && <option value={draft.cityId} disabled>Unavailable city</option>}
                    {cities.map(({ id, name, timeZone }) => <option key={id} value={id}>{name} ({timeZone})</option>)}
                  </select>
                </label>
                {field('neighborhood', 'Neighborhood', 120)}
                {field('meetingPoint', 'Meeting point', 500)}
              </>}
              {step === 2 && field('introduction', 'Story introduction', 4000, true)}
              {step === 3 && <>
                <label>Progression
                  <select className="form-field" value={draft.progression} onChange={event => {
                    const progression = event.target.value as ExperienceDraft['progression'];
                    setDraft({ ...draft, progression, challenges: draft.challenges.map(item => ({ ...item,
                      unlock: progression === 'DEPENDENCY' ? item.unlock : { challengeIds: [], mode: 'ALL', count: 1 } })) });
                  }}>
                    <option value="SEQUENTIAL">Sequential required challenges</option>
                    <option value="OPEN">Open exploration</option>
                    <option value="DEPENDENCY">Dependency unlocking</option>
                  </select>
                </label>
                <p className="text-sm text-muted">Sequential follows the required challenge order. Open exploration makes all applicable challenges available. Dependencies unlock challenges after verified evidence. Branch rules apply in every mode.</p>
                {draft.challenges.map((item, index) => (
                  <ChallengeEditor key={item.id} {...{ item, index, mapsKey }} count={draft.challenges.length} earlier={draft.challenges.slice(0, index)} progression={draft.progression}
                    change={(updated) => changeChallenge(item.id, updated)}
                    move={(offset) => moveChallenge(index, offset)}
                    remove={() => setDraft({ ...draft, challenges: draft.challenges.filter(({ id }) => id !== item.id) })} />
                ))}
                <button type="button" className="button-secondary justify-self-start" disabled={draft.challenges.length >= 30} onClick={() => setDraft({
                  ...draft, challenges: [...draft.challenges, {
                    id: crypto.randomUUID(), title: '', instructions: '', type: 'STORY', mode: 'ON_SUBMISSION',
                    criteria: '', answer: '', options: [], tolerance: 0,
                    hints: [], optional: false, branch: null, unlock: { challengeIds: [], mode: 'ALL', count: 1 }, verification: { challengeIds: [], mode: 'ALL', count: 1 }, rules: { maxAttempts: null, retryDelaySeconds: 0 },
                  }],
                })}>Add challenge</button>
              </>}
              {step === 4 && <>
                <label>Estimated duration (minutes)
                  <input className="form-field" type="number" min={1} max={1440} value={draft.durationMinutes || ''} onChange={(event) => setDraft({ ...draft, durationMinutes: Number(event.target.value) })} />
                </label>
                {field('instructions', 'Player rules (optional)', 4000, true)}
                {field('accessibility', 'Accessibility information (optional)', 2000, true)}
                {field('safety', 'Safety information (optional)', 2000, true)}
              </>}
              {step === 5 && <Preview draft={draft} city={cities.find(({ id }) => id === draft.cityId)?.name} />}
            </fieldset>
            {errors.length > 0 && <ul role="alert" className="hunt-feedback mt-4 list-inside list-disc">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
          </div>
          <footer className="studio-editor-footer">
            <p role="status">{pending ? 'Saving…' : dirty ? 'Unsaved changes' : status}</p>
            <div className="studio-editor-actions">
              {step > 0 && <button type="button" disabled={pending} className="button-secondary" onClick={() => goToStep(step - 1)}>Back</button>}
              <button type="button" disabled={pending} className="button-secondary" onClick={() => persist(false)}>Save draft</button>
              {step < steps.length - 1
                ? <button type="button" disabled={pending} className="button" onClick={() => goToStep(step + 1)}>Next</button>
                : <button type="button" disabled={pending} className="button" onClick={() => persist(true)}>Publish version</button>}
            </div>
          </footer>
        </section>
      </div>
    </div>
  );
}

function ExperienceLibrary({ cities, list, shareableSessions, open, headingRef }: {
  cities: StudioResponse['cities'];
  list: StudioExperience[];
  shareableSessions: StudioResponse['shareableSessions'];
  open: (experience?: StudioExperience) => void;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const create = (className: string) => (
    <button type="button" className={className} disabled={!cities.length} onClick={() => open()}>
      <span aria-hidden="true">+</span> New experience
    </button>
  );

  return (
    <div className="studio">
      <PageHeading title="Studio" headingRef={headingRef} description="Create experiences and schedule hunts."
        action={list.length > 0 && create('button')} />
      {!cities.length && <p className="hunt-feedback mt-4" role="status">Studio requires an enabled city before you can start a draft.</p>}
      {list.length ? (
        <ul className="studio-library">
          {list.map((experience) => {
            const cover = coverUrlSchema.safeParse(experience.draft.coverUrl);
            const place = [experience.draft.neighborhood, cities.find((city) => city.id === experience.draft.cityId)?.name].filter(Boolean).join(', ');
            const title = experience.draft.title || 'Untitled experience';
            return (
              <li className="section-panel studio-card" key={experience.id}>
                <div className="studio-card-cover">
                  {cover.success ? (
                    <Image src={cover.data} alt="" fill sizes="(max-width: 600px) 100vw, (max-width: 1024px) 50vw, 360px" unoptimized referrerPolicy="no-referrer" />
                  ) : <span className="studio-cover-placeholder"><Compass aria-hidden="true" /></span>}
                </div>
                <div className="studio-card-body">
                  <StatusBadge tone={experience.publishedVersion ? 'success' : 'neutral'}>
                    {experience.publishedVersion ? `Published v${experience.publishedVersion}` : 'Draft'}
                  </StatusBadge>
                  <h2 className="studio-card-title">{title}</h2>
                  {place && <p className="text-sm wrap-break-word text-muted">{place}</p>}
                </div>
                <div className="studio-card-actions">
                  {experience.publishedVersion > 0 && (
                    <Link className="button-secondary" href={`/studio/schedule?experience=${experience.id}`}>Schedule hunt</Link>
                  )}
                  <div className="flex shrink-0 gap-1">
                    <button type="button" className="icon-button" aria-label={`Edit ${title}`} title="Edit experience"
                      onClick={() => open(experience)}>
                      <Pencil aria-hidden="true" />
                    </button>
                    {shareableSessions.some(session => session.experienceId === experience.id) && (
                      <Link className="icon-button" href={`/studio/share?experience=${experience.id}`}
                        aria-label={`Share session for ${title}`} title="Share session">
                        <Share2 aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <TravelFeature title="Create your first experience">
          <p>Build a real-world adventure around the places, stories and challenges you want people to discover.</p>
          {create('button-on-dark')}
        </TravelFeature>
      )}
    </div>
  );
}

function Preview({ draft, city }: { draft: ExperienceDraft; city?: string }) {
  const preview = playerPreview(draft);
  const cover = coverUrlSchema.safeParse(preview.coverUrl);
  return (
    <article className="studio-preview">
      {cover.success && <Image src={cover.data} width={800} height={450} alt="" unoptimized referrerPolicy="no-referrer" className="studio-preview-cover" />}
      <h3 className="studio-preview-title">{preview.title || 'Untitled experience'}</h3>
      <p className="text-sm text-muted">{[preview.category, preview.neighborhood, city, preview.durationMinutes && `${preview.durationMinutes} min`].filter(Boolean).join(' · ')}</p>
      {[preview.description, preview.introduction].filter(Boolean).map((value, index) => <p key={index} className="whitespace-pre-wrap">{value}</p>)}
      <dl className="grid gap-2">
        {Object.entries({ 'Meeting point': preview.meetingPoint, Rules: preview.instructions, Accessibility: preview.accessibility, Safety: preview.safety }).filter(([, value]) => value).map(([label, value]) => (
          <div key={label}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap">{value}</dd></div>
        ))}
      </dl>
      <p className="text-sm text-muted">Progression: {preview.progression.toLowerCase()}</p>
      <ol className="grid gap-3">
        {preview.challenges.map((item, index) => (
          <li key={item.id} className="studio-preview-challenge">
            <h4 className="font-semibold">{index + 1}. {item.title || 'Untitled challenge'}</h4>
            <p className="text-sm text-muted">{item.optional ? 'Optional · ' : 'Required · '}{item.hintCount} hints available{!['STORY', 'CHOICE', 'COMPOSITE'].includes(item.type) && ` · ${item.rules.maxAttempts ?? 'Unlimited'} attempts · ${item.rules.retryDelaySeconds}s between unsuccessful attempts`}</p>
            {item.branch && <p className="text-sm text-muted">Route: {preview.challenges.find(candidate => candidate.id === item.branch?.challengeId)?.title} → {item.branch.option}</p>}
            {item.unlock.challengeIds.length > 0 && <p className="text-sm text-muted">Unlock: {item.unlock.mode} · {item.unlock.challengeIds.map(id => preview.challenges.find(candidate => candidate.id === id)?.title).join(', ')}</p>}
            {item.type === 'COMPOSITE' && <p className="text-sm text-muted">Verified evidence: {item.verification.mode}{item.verification.mode === 'N_OF_M' ? ` (${item.verification.count})` : ''} · {item.verification.challengeIds.map(id => preview.challenges.find(candidate => candidate.id === id)?.title).join(', ')}</p>}
            {item.type === 'GPS' && <p className="text-sm text-muted">Players use their current location to verify this checkpoint.</p>}
            <p className="whitespace-pre-wrap">{item.instructions}</p>
            {item.options.length > 0 && <ul className="list-disc pl-5">{item.options.map((option, i) => <li key={i}>{option}</li>)}</ul>}
          </li>
        ))}
      </ol>
    </article>
  );
}
