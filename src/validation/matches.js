import { z } from 'zod';

export const MATCH_STATUS = {
  SCHEDULED: 'scheduled',
  LIVE: 'live',
  FINISHED: 'finished',
};

const isoDateTimeValidator = z.iso.datetime({ offset: true });

const isoDateStringSchema = z.string().refine(
  (value) => isoDateTimeValidator.safeParse(value).success,
  { message: 'Must be a valid ISO date string' }
);

const nonEmptyStringSchema = z.string().trim().min(1);
const coercedPositiveIntSchema = z.coerce.number().int().positive();
const coercedNonNegativeIntSchema = z.coerce.number().int().nonnegative();

export const listMatchesQuerySchema = z.object({
  limit: coercedPositiveIntSchema.max(100).optional(),
});

export const matchIdParamSchema = z.object({
  id: coercedPositiveIntSchema,
});

export const createMatchSchema = z
  .object({
    sport: nonEmptyStringSchema,
    homeTeam: nonEmptyStringSchema,
    awayTeam: nonEmptyStringSchema,
    startTime: isoDateStringSchema,
    endTime: isoDateStringSchema,
    homeScore: coercedNonNegativeIntSchema.optional(),
    awayScore: coercedNonNegativeIntSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const startMs = Date.parse(data.startTime);
    const endMs = Date.parse(data.endTime);

    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      return;
    }

    if (endMs <= startMs) {
      ctx.addIssue({
        code: 'custom',
        message: 'endTime must be chronologically after startTime',
        path: ['endTime'],
      });
    }
  });

export const updateScoreSchema = z.object({
  homeScore: coercedNonNegativeIntSchema,
  awayScore: coercedNonNegativeIntSchema,
});
