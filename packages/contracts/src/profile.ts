import { z } from 'zod';

export const profileResponseSchema = z.object({
  id: z.uuid(),
  displayName: z.string().nullable(),
  role: z.enum(['MEMBER', 'ADMINISTRATOR']),
  capabilities: z.object({ play: z.boolean(), host: z.boolean(), moderate: z.boolean() }),
});

export type ProfileResponse = z.infer<typeof profileResponseSchema>;
