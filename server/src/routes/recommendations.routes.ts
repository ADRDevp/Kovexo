import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../middleware/auth.js';
import {
  getRecommendationsForUser,
  getSimilarRecommendations,
} from '../services/recommendations.service.js';
import { AppError } from '../utils/errors.js';

export const recommendationsRouter = Router();

const LimitQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(24).default(6),
});

recommendationsRouter.get('/for-you', optionalAuth, async (req, res, next) => {
  try {
    const { limit } = LimitQuerySchema.parse(req.query);
    const headerSession = req.headers['x-session-id'];
    const sessionId = Array.isArray(headerSession)
      ? (headerSession[0] ?? null)
      : (headerSession ?? null);

    const payload = await getRecommendationsForUser({
      userId: req.user?.id ?? null,
      sessionId,
      limit,
    });
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
});

recommendationsRouter.get('/similar/:productId', async (req, res, next) => {
  try {
    const productId = req.params.productId;
    if (!productId) {
      throw new AppError(400, 'INVALID_PRODUCT_ID', 'productId parameter is required');
    }
    const { limit } = LimitQuerySchema.parse(req.query);
    const payload = await getSimilarRecommendations({ productId, limit });
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
});
