'use client';

import { coverUrlSchema, playerPreview, type Challenge, type ExperienceDraft, type StudioExperience, type StudioResponse } from '@questera/contracts';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition, type Ref, type SetStateAction } from 'react';
import type { saveStudio } from './actions';
import { Compass } from '../../brand';
import { TravelFeature } from '../../travel-feature';
import { ChallengeEditor } from './challenge-editor';

const steps = ['Basics', 'Location', 'Story', 'Challenges', 'Play details', 'Preview'];
const blank = (cityId: string): ExperienceDraft => ({
  cityId, title: '', description: '', coverUrl: '', category: '', neighborhood: '', meetingPoint: '',
  accessibility: '', safety: '', durationMinutes: 0, introduction: '', instructions: '', challenges: [],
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
  const stepList = useRef<HTMLOListElement>(null);
  const focusTarget = useRef<typeof libraryHeading | null>(null);
  const editing = Boolean(draft);

  useEffect(() => {
    focusTarget.current?.current?.focus();
    focusTarget.current = null;

    const list = stepList.current;
    const current = list?.querySelector('[aria-current="step"]');
    if (!list || !current || list.scrollWidth <= list.clientWidth) return;
    const visible = list.getBoundingClientRect();
    const button = current.getBoundingClientRect();
    if (button.left - 4 < visible.left) list.scrollLeft += button.left - 4 - visible.left;
    else if (button.right + 4 > visible.right) list.scrollLeft += button.right + 4 - visible.right;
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

  function field(name: keyof Omit<ExperienceDraft, 'cityId' | 'durationMinutes' | 'challenges'>, label: string, maxLength: number, multiline = false) {
    if (!draft) return null;
    const props = {
      value: draft[name], maxLength,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setDraft({ ...draft, [name]: event.target.value }),
    };
    return <label>{label}{multiline ? <textarea rows={4} {...props} /> : <input type={name === 'coverUrl' ? 'url' : 'text'} {...props} />}</label>;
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
      <button type="button" className="studio-back" disabled={pending} onClick={close}>
        <span aria-hidden="true">←</span> Your experiences
      </button>
      <header className="page-heading">
        <h1 ref={editorHeading} tabIndex={-1}>{draft.title || 'Untitled experience'}</h1>
        <span className="studio-badge">{version ? `Published v${version}` : 'Draft'}</span>
      </header>
      <div className="studio-workspace">
        <nav aria-label="Authoring steps" className="studio-steps">
          <ol ref={stepList}>
            {steps.map((label, index) => (
              <li key={label}>
                <button type="button" disabled={pending} aria-current={index === step ? 'step' : undefined} onClick={() => goToStep(index)}>
                  {label}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <section className="studio-editor" aria-labelledby="studio-current-step">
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
                  <select value={draft.cityId} onChange={(event) => setDraft({ ...draft, cityId: event.target.value })}>
                    {!cities.some(({ id }) => id === draft.cityId) && <option value={draft.cityId} disabled>Unavailable city</option>}
                    {cities.map(({ id, name, timeZone }) => <option key={id} value={id}>{name} ({timeZone})</option>)}
                  </select>
                </label>
                {field('neighborhood', 'Neighborhood', 120)}
                {field('meetingPoint', 'Meeting point', 500)}
              </>}
              {step === 2 && field('introduction', 'Story introduction', 4000, true)}
              {step === 3 && <>
                {draft.challenges.map((item, index) => (
                  <ChallengeEditor key={item.id} {...{ item, index, mapsKey }} count={draft.challenges.length}
                    change={(updated) => changeChallenge(item.id, updated)}
                    move={(offset) => moveChallenge(index, offset)}
                    remove={() => setDraft({ ...draft, challenges: draft.challenges.filter(({ id }) => id !== item.id) })} />
                ))}
                <button type="button" className="button-secondary justify-self-start" disabled={draft.challenges.length >= 30} onClick={() => setDraft({
                  ...draft, challenges: [...draft.challenges, {
                    id: crypto.randomUUID(), title: '', instructions: '', type: 'STORY', mode: 'ON_SUBMISSION',
                    criteria: '', answer: '', options: [], tolerance: 0,
                  }],
                })}>Add challenge</button>
              </>}
              {step === 4 && <>
                <label>Estimated duration (minutes)
                  <input type="number" min={1} max={1440} value={draft.durationMinutes || ''} onChange={(event) => setDraft({ ...draft, durationMinutes: Number(event.target.value) })} />
                </label>
                {field('instructions', 'Player rules (optional)', 4000, true)}
                {field('accessibility', 'Accessibility information (optional)', 2000, true)}
                {field('safety', 'Safety information (optional)', 2000, true)}
              </>}
              {step === 5 && <Preview draft={draft} city={cities.find(({ id }) => id === draft.cityId)?.name} />}
            </fieldset>
            {errors.length > 0 && <ul role="alert" className="studio-errors">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
          </div>
          <footer className="studio-editor-footer">
            <p role="status">{pending ? 'Saving…' : dirty ? 'Unsaved changes' : status}</p>
            <div className="studio-editor-actions">
              {step > 0 && <button type="button" disabled={pending} className="button-secondary" onClick={() => goToStep(step - 1)}>Back</button>}
              <button type="button" disabled={pending} className="button-secondary" onClick={() => persist(false)}>Save draft</button>
              {step < steps.length - 1
                ? <button type="button" disabled={pending} className="button" onClick={() => goToStep(step + 1)}>Next <span aria-hidden="true">→</span></button>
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
  const create = (
    <button type="button" className="button" disabled={!cities.length} onClick={() => open()}>
      <span aria-hidden="true">+</span> New experience
    </button>
  );

  return (
    <div className="studio">
      <header className="page-heading page-heading-actions">
        <div>
          <h1 ref={headingRef} tabIndex={-1}>Studio</h1>
          <p>Your experiences</p>
        </div>
        {list.length > 0 && create}
      </header>
      {!cities.length && <p className="studio-errors" role="status">Studio requires an enabled city before you can start a draft.</p>}
      {list.length ? (
        <ul className="studio-library">
          {list.map((experience) => {
            const cover = coverUrlSchema.safeParse(experience.draft.coverUrl);
            const place = [experience.draft.neighborhood, cities.find((city) => city.id === experience.draft.cityId)?.name].filter(Boolean).join(', ');
            const title = experience.draft.title || 'Untitled experience';
            return (
              <li className="studio-card-container" key={experience.id}>
                <button type="button" className="studio-card" onClick={() => open(experience)}>
                  <span className="studio-card-cover">
                    {cover.success ? (
                      <Image src={cover.data} alt="" fill sizes="(max-width: 600px) 100vw, (max-width: 1024px) 50vw, 360px" unoptimized referrerPolicy="no-referrer" />
                    ) : <span className="studio-cover-placeholder" aria-hidden="true"><Compass /></span>}
                    <span className="studio-badge">{experience.publishedVersion ? `Published v${experience.publishedVersion}` : 'Draft'}</span>
                  </span>
                  <span className="studio-card-title">{title}</span>
                  {place && <span className="studio-card-place">{place}</span>}
                </button>
                <details className="studio-card-settings" name="studio-card-settings" onKeyDown={(event) => {
                  if (event.key === 'Escape' && event.currentTarget.open) {
                    event.currentTarget.open = false;
                    event.currentTarget.querySelector('summary')?.focus();
                  }
                }}>
                  <summary aria-label={`Settings for ${title}`} title="Experience settings">
                    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
                      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M10 3h4l.6 2.5 1.5.9 2.5-.8 2 3.5-1.9 1.7v1.8l1.9 1.7-2 3.5-2.5-.8-1.5.9L14 21h-4l-.6-2.5-1.5-.9-2.5.8-2-3.5 1.9-1.7v-1.8L3.4 9.7l2-3.5 2.5.8 1.5-.9z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  </summary>
                  <div className="studio-card-options">
                    <button type="button" onClick={() => open(experience)}>Edit experience</button>
                    {experience.publishedVersion > 0 && <Link href={`/studio/schedule?experience=${experience.id}`}>Schedule hunt</Link>}
                    {shareableSessions.some(session => session.experienceId === experience.id) && (
                      <Link href={`/studio/share?experience=${experience.id}`}>Share session</Link>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      ) : (
        <TravelFeature title="Create your first experience">
          <p>Build a real-world adventure around the places, stories and challenges you want people to discover.</p>
          {create}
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
      <ol className="grid gap-3">
        {preview.challenges.map((item, index) => (
          <li key={item.id} className="studio-preview-challenge">
            <h4 className="font-semibold">{index + 1}. {item.title || 'Untitled challenge'}</h4>
            {item.type === 'GPS' && <p className="text-sm text-muted">Players use their current location to verify this checkpoint.</p>}
            <p className="whitespace-pre-wrap">{item.instructions}</p>
            {item.options.length > 0 && <ul className="list-disc pl-5">{item.options.map((option, i) => <li key={i}>{option}</li>)}</ul>}
          </li>
        ))}
      </ol>
    </article>
  );
}
