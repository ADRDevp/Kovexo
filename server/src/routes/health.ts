import { Router } from 'express';
import { EVENT_WEIGHTS } from '@kovexo/shared';
import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const redisReply = await redis.ping();

    res.status(200).json({
      service: 'kovexo-server',
      status: 'ok',
      database: 'connected',
      redis: redisReply === 'PONG' ? 'connected' : redisReply,
      timestamp: new Date().toISOString(),
      eventWeights: EVENT_WEIGHTS,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown infrastructure error';
    res.status(503).json({
      service: 'kovexo-server',
      status: 'error',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});
