import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/db.js';
import { commentary } from '../db/schema.js';
import { matchIdParamSchema } from '../validation/matches.js';
import {
    createCommentarySchema,
    listCommentaryQuerySchema,
} from '../validation/commetary.js';

export const commentaryRouter = Router({ mergeParams: true });

const MAX_LIMIT = 100;

commentaryRouter.get('/', async (req, res) => {
    try {
        const paramResult = matchIdParamSchema.safeParse(req.params);
        if (!paramResult.success) {
            return res.status(400).json({
                error: 'Invalid match ID',
                details: paramResult.error.issues,
            });
        }

        const queryResult = listCommentaryQuerySchema.safeParse(req.query);
        if (!queryResult.success) {
            return res.status(400).json({
                error: 'Invalid query parameters',
                details: queryResult.error.issues,
            });
        }

        const { id: matchId } = paramResult.data;
        const limit = Math.min(queryResult.data.limit ?? 100, MAX_LIMIT);

        const data = await db
            .select()
            .from(commentary)
            .where(eq(commentary.matchId, matchId))
            .orderBy(desc(commentary.createdAt))
            .limit(limit);

        return res.status(200).json({ data });
    } catch (error) {
        console.error('Failed to list commentary:', error);
        return res.status(500).json({ error: 'Failed to list commentary' });
    }
});

commentaryRouter.post('/', async (req, res) => {
    try {
        const paramResult = matchIdParamSchema.safeParse(req.params);
        if (!paramResult.success) {
            return res.status(400).json({
                error: 'Invalid match ID',
                details: paramResult.error.issues,
            });
        }

        const bodyResult = createCommentarySchema.safeParse(req.body);
        if (!bodyResult.success) {
            return res.status(400).json({
                error: 'Invalid commentary payload',
                details: bodyResult.error.issues,
            });
        }

        const { id: matchId } = paramResult.data;
        const { minutes, sequence, eventType, ...rest } = bodyResult.data;

        const [createdCommentary] = await db
            .insert(commentary)
            .values({
                ...rest,
                matchId,
                minute: minutes,
                sequence: sequence ?? 0,
                eventType: eventType ?? 'commentary',
            })
            .returning();

        if (res.app.locals.broadcastCommentary) {
            res.app.locals.broadcastCommentary(createdCommentary.matchId, createdCommentary);
        }

        return res.status(201).json({ data: createdCommentary });
    } catch (error) {
        if (error?.code === '23503' || error?.cause?.code === '23503') {
            return res.status(404).json({ error: 'Match not found' });
        }

        console.error('Failed to create commentary:', error);
        return res.status(500).json({ error: 'Failed to create commentary' });
    }
});