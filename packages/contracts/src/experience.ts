import { z } from 'zod';
import type { Participation } from './scheduled-session.js';
import { unreachableChallenge } from './progression.js';

const text = (max: number) => z.string().trim().max(max);
export const coverUrlSchema = z.url({ protocol: /^https$/ }).max(2048);
const modes = z.enum(['MANUAL', 'AUTOMATIC', 'ON_SUBMISSION']);
const types = z.enum(['PHOTO', 'TEXT', 'NUMERIC', 'MULTIPLE_CHOICE', 'STORY', 'GPS', 'CHOICE', 'COMPOSITE']);
const formats = z.enum(['CHALLENGE_LIST', 'MAP_ADVENTURE']);

export const challengeConditionSchema = z.object({
  challengeIds: z.array(z.uuid()).max(30).default([]),
  mode: z.enum(['ALL', 'ANY', 'N_OF_M']).default('ALL'),
  count: z.number().int().min(1).max(30).default(1),
});
const emptyCondition = { challengeIds: [], mode: 'ALL' as const, count: 1 };

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const stopSchema = z.object({
  id: z.uuid(),
  title: text(120),
  arrivalNote: text(1000),
  latitude: latitude.optional(),
  longitude: longitude.optional(),
});
const checkpointSchema = z.object({
  latitude: latitude.optional(),
  longitude: longitude.optional(),
  radiusMeters: z.number().min(1).max(1000).optional(),
  maxAccuracyMeters: z.number().min(1).max(1000).optional(),
});

export const locationSubmissionSchema = z.object({
  id: z.uuid(),
  challengeId: z.uuid(),
  location: z.object({
    latitude,
    longitude,
    accuracyMeters: z.number().nonnegative(),
    capturedAt: z.number().int().nonnegative(),
  }),
});
export type LocationSubmission = z.infer<typeof locationSubmissionSchema>;

export const challengeSchema = z.object({
  id: z.uuid(),
  stopId: z.uuid().optional(),
  title: text(120),
  instructions: text(4000),
  type: types,
  mode: modes,
  criteria: text(2000),
  answer: text(500),
  tolerance: z.number().min(0).max(1e9),
  options: z.array(text(200)).max(8),
  checkpoint: checkpointSchema.optional(),
  hints: z.array(text(1000)).max(5).default([]),
  optional: z.boolean().default(false),
  unlock: challengeConditionSchema.default(emptyCondition),
  verification: challengeConditionSchema.default(emptyCondition),
  branch: z.object({ challengeId: z.uuid(), option: text(200) }).nullable().default(null),
  rules: z.object({
    maxAttempts: z.number().int().min(1).max(1000).nullable().default(null),
    retryDelaySeconds: z.number().int().min(0).max(3600).default(0),
  }).default({ maxAttempts: null, retryDelaySeconds: 0 }),
}).superRefine((item, ctx) => {
  if (!verificationModes(item.type).includes(item.mode)) {
    ctx.addIssue({ code: 'custom', path: ['mode'], message: 'Choose a verification mode supported by this challenge.' });
  }
  if (item.type !== 'GPS' && item.checkpoint) {
    ctx.addIssue({ code: 'custom', path: ['checkpoint'], message: 'Only GPS challenges can have a checkpoint.' });
  }
});

export function verificationModes(type: z.infer<typeof types>): z.infer<typeof modes>[] {
  if (type === 'STORY' || type === 'CHOICE') return ['ON_SUBMISSION'];
  if (type === 'COMPOSITE') return ['AUTOMATIC'];
  if (type === 'PHOTO') return ['MANUAL', 'ON_SUBMISSION'];
  if (type === 'MULTIPLE_CHOICE' || type === 'GPS') return ['AUTOMATIC'];
  return ['AUTOMATIC', 'MANUAL', 'ON_SUBMISSION'];
}

export const experienceDraftSchema = z.object({
  title: text(120),
  description: text(4000),
  coverUrl: z.union([z.literal(''), coverUrlSchema]),
  category: text(80),
  cityId: z.uuid(),
  neighborhood: text(120),
  meetingPoint: text(500),
  accessibility: text(2000),
  safety: text(2000),
  durationMinutes: z.number().int().min(0).max(1440),
  introduction: text(4000),
  instructions: text(4000),
  format: formats.default('CHALLENGE_LIST'),
  stops: z.array(stopSchema).max(30).default([]),
  progression: z.enum(['SEQUENTIAL', 'OPEN', 'DEPENDENCY']).default('SEQUENTIAL'),
  challenges: z.array(challengeSchema).max(30),
}).refine((draft) => new Set(draft.challenges.map(({ id }) => id)).size === draft.challenges.length, {
  path: ['challenges'], message: 'Challenge identifiers must be unique.',
}).refine((draft) => new Set(draft.stops.map(({ id }) => id)).size === draft.stops.length, {
  path: ['stops'], message: 'Stop identifiers must be unique.',
}).refine((draft) => new TextEncoder().encode(JSON.stringify(draft)).length <= 90_000, {
  message: 'This draft is too large. Shorten the descriptions or challenge instructions.',
});

export const publicationSchema = experienceDraftSchema.superRefine((draft, ctx) => {
  for (const field of ['title', 'description', 'category', 'neighborhood', 'meetingPoint', 'introduction'] as const) {
    if (!draft[field]) {
      ctx.addIssue({ code: 'custom', path: [field], message: 'This field is required.' });
    }
  }
  if (draft.durationMinutes < 1) {
    ctx.addIssue({ code: 'custom', path: ['durationMinutes'], message: 'Enter an estimated duration.' });
  }
  if (!draft.challenges.length) {
    ctx.addIssue({ code: 'custom', path: ['challenges'], message: 'Add at least one challenge.' });
  }
  if (!draft.challenges.some(item => !item.optional && !item.branch)) {
    ctx.addIssue({ code: 'custom', path: ['challenges'], message: 'Add at least one required challenge outside a branch.' });
  }
  const mapAdventure = draft.format === 'MAP_ADVENTURE';
  const stopOrder = new Map(draft.stops.map((stop, index) => [stop.id, index]));
  let previousStop = -1;
  if (mapAdventure) {
    if (draft.progression !== 'SEQUENTIAL') {
      ctx.addIssue({ code: 'custom', path: ['progression'], message: 'Map adventures use sequential progression.' });
    }
    if (draft.stops.length < 2) ctx.addIssue({ code: 'custom', path: ['stops'], message: 'Add at least two stops.' });
    draft.stops.forEach((stop, index) => {
      const issue = (field: string, message: string) => ctx.addIssue({ code: 'custom', path: ['stops', index, field], message });
      if (!stop.title) issue('title', 'Enter a stop title.');
      if (!stop.arrivalNote) issue('arrivalNote', 'Enter an arrival note.');
      if (stop.latitude === undefined || stop.longitude === undefined) issue('latitude', 'Place a pin or enter both coordinates.');
      if (!draft.challenges.some(item => item.stopId === stop.id && !item.optional)) {
        issue('challenges', 'Add at least one required challenge to this stop.');
      }
    });
  } else if (draft.stops.length) {
    ctx.addIssue({ code: 'custom', path: ['stops'], message: 'Stops require a map adventure.' });
  }
  draft.challenges.forEach((item, index) => {
    const issue = (field: keyof typeof item, message: string) =>
      ctx.addIssue({ code: 'custom', path: ['challenges', index, field], message });
    if (mapAdventure) {
      const order = item.stopId === undefined ? undefined : stopOrder.get(item.stopId);
      if (order === undefined) issue('stopId', 'Assign this challenge to a route stop.');
      else if (order < previousStop) issue('stopId', 'Group challenges in route stop order.');
      else previousStop = order;
      if (item.type === 'CHOICE' || item.type === 'COMPOSITE') issue('type', 'Choose a supported map adventure challenge type.');
      if (item.branch) issue('branch', 'Map adventures follow a single route.');
    } else if (item.stopId) {
      issue('stopId', 'Challenge lists do not use route stops.');
    }
    if (!item.title) issue('title', 'Enter a challenge title.');
    if (!item.instructions) issue('instructions', 'Enter challenge instructions.');
    if (item.hints.some((hint) => !hint)) issue('hints', 'Fill in or remove empty hints.');
    if (item.mode === 'MANUAL' && !item.criteria) issue('criteria', 'Enter review criteria.');
    if (item.type === 'GPS') {
      const checkpoint = item.checkpoint;
      if (checkpoint?.latitude === undefined || checkpoint.longitude === undefined) {
        issue('checkpoint', 'Choose a checkpoint or enter its latitude and longitude.');
      }
      if (checkpoint?.radiusMeters === undefined || checkpoint.maxAccuracyMeters === undefined) {
        issue('checkpoint', 'Enter the discovery radius and required accuracy in meters.');
      }
    } else if (item.mode === 'AUTOMATIC' && item.type !== 'COMPOSITE' && !item.answer) {
      issue('answer', 'Enter the expected answer.');
    }
    if (item.type === 'NUMERIC' && item.mode === 'AUTOMATIC' && item.answer && !Number.isFinite(Number(item.answer))) {
      issue('answer', 'Enter a finite number.');
    }
    if (item.type === 'MULTIPLE_CHOICE' || item.type === 'CHOICE') {
      if (item.options.length < 2 || item.options.some((option) => !option) || new Set(item.options).size !== item.options.length) {
        issue('options', 'Enter at least two unique, nonempty choices.');
      }
      if (item.type === 'MULTIPLE_CHOICE' && item.answer && !item.options.includes(item.answer)) issue('answer', 'Select one of the choices.');
    }
    const earlier = draft.challenges.slice(0, index);
    for (const field of ['unlock', 'verification'] as const) {
      const condition = item[field];
      if (new Set(condition.challengeIds).size !== condition.challengeIds.length ||
        condition.challengeIds.some(id => !earlier.some(candidate => candidate.id === id))) {
        issue(field, 'Conditions must reference unique earlier challenges. Reorder challenges to avoid cycles.');
      }
      if (condition.mode === 'N_OF_M' && condition.count > condition.challengeIds.length) {
        issue(field, 'The required count must not exceed the number of selected challenges.');
      }
    }
    if (draft.progression !== 'DEPENDENCY' && item.unlock.challengeIds.length) issue('unlock', 'Choose dependency progression to configure unlocking.');
    if (item.type === 'COMPOSITE' && !item.verification.challengeIds.length) issue('verification', 'Select evidence challenges for composite verification.');
    if (item.type !== 'COMPOSITE' && item.verification.challengeIds.length) issue('verification', 'Only composite challenges can configure evidence conditions.');
    if (item.type === 'CHOICE' && item.optional) issue('optional', 'Route choices must be required.');
    if (item.branch) {
      const source = earlier.find(candidate => candidate.id === item.branch?.challengeId);
      if (source?.type !== 'CHOICE' || !source.options.includes(item.branch.option)) {
        issue('branch', 'Choose an earlier route choice and one of its current options.');
      }
    }
  });
  if (!ctx.issues.length) {
    const unreachable = unreachableChallenge(draft);
    if (unreachable) ctx.addIssue({ code: 'custom', path: ['challenges'], message: `A route cannot reach this challenge: ${unreachable}. Check branch and evidence conditions.` });
  }
});

export type ExperienceDraft = z.infer<typeof experienceDraftSchema>;
export type Challenge = z.infer<typeof challengeSchema>;
export type AdventureStop = z.infer<typeof stopSchema>;
export type StudioCity = { id: string; name: string; timeZone: string };
export type StudioExperience = { id: string; revision: number; publishedVersion: number; draft: ExperienceDraft };
export type StudioShareableSession = {
  id: string;
  experienceId: string;
  startsAt: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  format: Participation;
};
export type StudioResponse = {
  cities: StudioCity[];
  experiences: StudioExperience[];
  shareableSessions: StudioShareableSession[];
};

export function playerPreview(draft: ExperienceDraft) {
  const { challenges, ...details } = draft;
  return {
    ...details,
    challenges: challenges.map(({ id, title, instructions, type, options, hints, rules, optional, unlock, verification, branch }) => ({
      id, title, instructions, type, hintCount: hints.length, rules, optional, unlock, verification, branch,
      options: type === 'MULTIPLE_CHOICE' || type === 'CHOICE' ? options : [],
    })),
  };
}

export const studioMutationSchema = z.object({
  baseline: z.object({ id: z.uuid(), revision: z.number().int().positive().max(2147483647) }).optional(),
  publish: z.boolean(),
  draft: experienceDraftSchema,
});
