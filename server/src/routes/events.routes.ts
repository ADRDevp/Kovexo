import { Router } from 'express';
import { EVENT_WEIGHTS, TrackEventInputSchema } from '@kovexo/shared';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { optionalAuth } from '../middleware/auth.js';

export const eventsRouter = Router();

eventsRouter.post('/', optionalAuth, (req, res, next) => {
  try {
    const input = TrackEventInputSchema.parse(req.body);
    const weight = EVENT_WEIGHTS[input.eventType];
    const userId = req.user?.id ?? null;

    // Fire-and-forget non-blocking telemetry persistence
    void prisma.userEvent
      .create({
        data: {
          userId,
          sessionId: input.sessionId,
          productId: input.productId,
          eventType: input.eventType,
          weight,
        },
      })
      .catch((error: unknown) => {
        if (env.NODE_ENV !== 'test') {
          console.warn('[Telemetry] Failed to persist UserEvent:', error);
        }
      });

    res.status(202).json({
      accepted: true,
      eventType: input.eventType,
      weight,
    });
  } catch (error) {
    next(error);
  }
});
