import { z } from 'zod';

export const scheduleSessionSchema = z.object({
  experienceId: z.uuid(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  capacity: z.number().int().min(1).max(2_147_483_647),
  allowLateEntry: z.boolean(),
});

export const registerSessionSchema = z.object({
  inviteCode: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
