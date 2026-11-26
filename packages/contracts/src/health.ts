import { z } from 'zod';

export const healthResponseSchema = z.union([
  z.object({ status: z.literal('ok'), database: z.literal('up') }),
  z.object({ status: z.literal('degraded'), database: z.literal('down') }),
]);

export type HealthResponse = z.infer<typeof healthResponseSchema>;
