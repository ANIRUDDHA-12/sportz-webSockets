import { z } from 'zod';

const coercedPositiveIntSchema = z.coerce.number().int().positive();
const coercedNonNegativeIntSchema = z.coerce.number().int().nonnegative();

export const listCommentaryQuerySchema = z.object({
  limit: coercedPositiveIntSchema.max(100).optional(),
});

export const createCommentarySchema = z.object({
  minutes: coercedNonNegativeIntSchema,
  sequence: coercedNonNegativeIntSchema.optional(),
  period: z.string().optional(),
  eventType: z.string().optional(),
  actor: z.string().optional(),
  team: z.string().optional(),
  message: z.string().trim().min(1, 'Message is required'),
  metadata: z.record(z.string(), z.unknown()).optional(),
  tags: z.array(z.string()).optional(),
});
