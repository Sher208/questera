import { z } from 'zod';

export const participationSchema = z.enum(['SOLO', 'TEAM']);
export const competitionSchema = z.enum(['COMPLETION', 'FASTEST_FINISH']);
const inviteCodeSchema = z.string().regex(/^[a-f0-9]{64}$/);

export const scheduleSessionSchema = z.object({
  experienceId: z.uuid(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  capacity: z.number().int().min(1).max(2_147_483_647),
  allowLateEntry: z.boolean(),
  format: participationSchema.default('SOLO'),
  competition: competitionSchema.default('COMPLETION'),
  reviewMinutes: z.number().int().min(0).max(1440).default(60),
});

export type ScheduledSession = { id: string; inviteCode: string | null };

export const sessionJoinKeySchema = z.string().trim().max(101).toLowerCase()
  .transform((value, ctx) => {
    const parts = value.split('.');
    const sessionId = z.uuid().safeParse(parts[0]);
    const inviteCode = parts.at(1);
    if (parts.length > 2 || !sessionId.success ||
      (inviteCode !== undefined && !inviteCodeSchema.safeParse(inviteCode).success)) {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid join key.' });
      return z.NEVER;
    }
    return { sessionId: sessionId.data, inviteCode };
  });

export const registerSessionSchema = z.object({
  inviteCode: inviteCodeSchema.optional(),
});

export const createTeamSchema = z.object({ name: z.string().trim().min(1).max(60) });
export const joinTeamSchema = z.object({ inviteCode: inviteCodeSchema });
export const moderateSessionSchema = z.object({
  action: z.enum(['UNLIST', 'CANCEL']),
  reason: z.string().trim().min(1).max(1000),
});

export type Participation = z.infer<typeof participationSchema>;
export type Competition = z.infer<typeof competitionSchema>;
export type SessionStatus = 'UPCOMING' | 'ACTIVE' | 'CLOSED' | 'CANCELLED';
export type Standings = {
  state: 'PROVISIONAL' | 'FINAL';
  reviewEndsAt: string;
  entries: {
    id: string;
    name: string;
    rank: number;
    points: number;
    elapsedMs: number | null;
  }[];
};
