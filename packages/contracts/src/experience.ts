import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max);
export const coverUrlSchema = z.url({ protocol: /^https$/ }).max(2048);
const modes = z.enum(['MANUAL', 'AUTOMATIC', 'ON_SUBMISSION']);
const types = z.enum(['PHOTO', 'TEXT', 'NUMERIC', 'MULTIPLE_CHOICE', 'STORY', 'GPS', 'ROUTE_CHOICE']);
const challengeId = z.uuid().transform((id) => id.toLowerCase());
const route = z.object({ label: text(200), nextChallengeId: challengeId.optional() });

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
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
  id: challengeId,
  title: text(120),
  instructions: text(4000),
  type: types,
  mode: modes,
  criteria: text(2000),
  answer: text(500),
  tolerance: z.number().min(0).max(1e9),
  options: z.array(text(200)).max(8),
  checkpoint: checkpointSchema.optional(),
  nextChallengeId: challengeId.optional(),
  routes: z.tuple([route, route]).optional(),
}).superRefine((item, ctx) => {
  if (!verificationModes(item.type).includes(item.mode)) {
    ctx.addIssue({ code: 'custom', path: ['mode'], message: 'Choose a verification mode supported by this challenge.' });
  }
  if (item.type !== 'GPS' && item.checkpoint) {
    ctx.addIssue({ code: 'custom', path: ['checkpoint'], message: 'Only GPS challenges can have a checkpoint.' });
  }
  if (item.type === 'ROUTE_CHOICE' && item.nextChallengeId) {
    ctx.addIssue({ code: 'custom', path: ['nextChallengeId'], message: 'Set a destination for each route.' });
  }
  if (item.type !== 'ROUTE_CHOICE' && item.routes) {
    ctx.addIssue({ code: 'custom', path: ['routes'], message: 'Only route choices can offer routes.' });
  }
});

export function verificationModes(type: z.infer<typeof types>): z.infer<typeof modes>[] {
  if (type === 'STORY' || type === 'ROUTE_CHOICE') return ['ON_SUBMISSION'];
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
  challenges: z.array(challengeSchema).max(30),
}).refine((draft) => new Set(draft.challenges.map(({ id }) => id)).size === draft.challenges.length, {
  path: ['challenges'], message: 'Challenge identifiers must be unique.',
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
  const positions = new Map(draft.challenges.map(({ id }, index) => [id, index]));
  const reachable = new Set(draft.challenges.slice(0, 1).map(({ id }) => id));
  let invalidTransition = false;

  draft.challenges.forEach((item, index) => {
    const issue = (field: keyof typeof item, message: string) =>
      ctx.addIssue({ code: 'custom', path: ['challenges', index, field], message });
    const connect = (destination: string | undefined, field: 'routes' | 'nextChallengeId') => {
      if (destination === undefined || (positions.get(destination) ?? -1) <= index) {
        issue(field, `Challenge ${index + 1} must point to a later challenge.`);
        invalidTransition = true;
      } else if (reachable.has(item.id)) {
        reachable.add(destination);
      }
    };

    if (item.type === 'ROUTE_CHOICE') {
      const [first, second] = item.routes ?? [];
      if (!first?.label || !second?.label || first.label.toLowerCase() === second.label.toLowerCase()) {
        issue('routes', 'Enter two different route labels.');
      }
      if (first?.nextChallengeId && first.nextChallengeId === second?.nextChallengeId) {
        issue('routes', 'Choose different destinations for the two routes.');
      }
      connect(first?.nextChallengeId, 'routes');
      connect(second?.nextChallengeId, 'routes');
    } else {
      const destination = item.nextChallengeId ?? draft.challenges[index + 1]?.id;
      if (destination) connect(destination, 'nextChallengeId');
    }
    if (!item.title) issue('title', 'Enter a challenge title.');
    if (!item.instructions) issue('instructions', 'Enter challenge instructions.');
    if (item.mode === 'MANUAL' && !item.criteria) issue('criteria', 'Enter review criteria.');
    if (item.type === 'GPS') {
      const checkpoint = item.checkpoint;
      if (checkpoint?.latitude === undefined || checkpoint.longitude === undefined) {
        issue('checkpoint', 'Choose a checkpoint or enter its latitude and longitude.');
      }
      if (checkpoint?.radiusMeters === undefined || checkpoint.maxAccuracyMeters === undefined) {
        issue('checkpoint', 'Enter the discovery radius and required accuracy in meters.');
      }
    } else if (item.mode === 'AUTOMATIC' && !item.answer) {
      issue('answer', 'Enter the expected answer.');
    }
    if (item.type === 'NUMERIC' && item.mode === 'AUTOMATIC' && item.answer && !Number.isFinite(Number(item.answer))) {
      issue('answer', 'Enter a finite number.');
    }
    if (item.type === 'MULTIPLE_CHOICE') {
      if (item.options.length < 2 || item.options.some((option) => !option) || new Set(item.options).size !== item.options.length) {
        issue('options', 'Enter at least two unique, nonempty choices.');
      }
      if (item.answer && !item.options.includes(item.answer)) issue('answer', 'Select one of the choices.');
    }
  });

  if (!invalidTransition) {
    draft.challenges.forEach(({ id }, index) => {
      if (!reachable.has(id)) {
        ctx.addIssue({ code: 'custom', path: ['challenges', index], message: `Challenge ${index + 1} is unreachable from the start.` });
      }
    });
  }
});

export type ExperienceDraft = z.infer<typeof experienceDraftSchema>;
export type Challenge = z.infer<typeof challengeSchema>;
export type StudioCity = { id: string; name: string; timeZone: string };
export type StudioExperience = { id: string; revision: number; publishedVersion: number; draft: ExperienceDraft };
export type StudioResponse = { cities: StudioCity[]; experiences: StudioExperience[] };

export function nextChallengeId(challenges: Challenge[], challenge: Challenge, choice?: string) {
  if (challenge.type === 'ROUTE_CHOICE') {
    return challenge.routes?.find(({ label }) => label === choice)?.nextChallengeId;
  }
  const index = challenges.findIndex(({ id }) => id === challenge.id);
  return challenge.nextChallengeId ?? challenges[index + 1]?.id;
}

export function linearChallengeTotal(challenges: Challenge[]) {
  return challenges.some(({ type }) => type === 'ROUTE_CHOICE') ? null : challenges.length;
}

export function playerChallenge({ id, title, instructions, type, options, routes }: Challenge) {
  return {
    id, title, instructions, type,
    options: type === 'ROUTE_CHOICE' ? (routes?.map(({ label }) => label) ?? []) : type === 'MULTIPLE_CHOICE' ? options : [],
  };
}

export function playerPreview(draft: ExperienceDraft) {
  const { challenges, ...details } = draft;
  return {
    ...details,
    challenges: challenges.map(playerChallenge),
  };
}

export const studioMutationSchema = z.object({
  baseline: z.object({ id: z.uuid(), revision: z.number().int().positive().max(2147483647) }).optional(),
  publish: z.boolean(),
  draft: experienceDraftSchema,
});
