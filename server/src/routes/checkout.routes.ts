import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { createCheckoutSession, fulfillOrderPayment } from '../services/checkout.service.js';
import { AppError } from '../utils/errors.js';

export const checkoutRouter = Router();

const SimulateSuccessSchema = z
  .object({
    orderId: z.string().min(1).optional(),
    sessionId: z.string().min(1).optional(),
  })
  .refine((data) => Boolean(data.orderId || data.sessionId), {
    message: 'Provide orderId or sessionId',
  });

checkoutRouter.post('/session', requireAuth, async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }
    const result = await createCheckoutSession(req.user.id);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

checkoutRouter.post('/simulate-success', requireAuth, async (req, res, next) => {
  try {
    if (env.NODE_ENV === 'production') {
      throw new AppError(403, 'FORBIDDEN', 'Checkout simulation is disabled in production');
    }
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    const input = SimulateSuccessSchema.parse(req.body);
    let targetOrderId = input.orderId;

    if (!targetOrderId && input.sessionId) {
      const orderBySession = await prisma.order.findUnique({
        where: { stripeSessionId: input.sessionId },
        select: { id: true, userId: true },
      });
      if (!orderBySession) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Order for sessionId not found');
      }
      if (orderBySession.userId !== req.user.id && req.user.role !== 'ADMIN') {
        throw new AppError(403, 'FORBIDDEN', 'You cannot fulfill another user order');
      }
      targetOrderId = orderBySession.id;
    } else if (targetOrderId) {
      const order = await prisma.order.findUnique({
        where: { id: targetOrderId },
        select: { id: true, userId: true },
      });
      if (!order) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
      }
      if (order.userId !== req.user.id && req.user.role !== 'ADMIN') {
        throw new AppError(403, 'FORBIDDEN', 'You cannot fulfill another user order');
      }
    }

    if (!targetOrderId) {
      throw new AppError(400, 'MISSING_ORDER', 'Unable to resolve target order');
    }

    const result = await fulfillOrderPayment({
      orderId: targetOrderId,
      stripePaymentIntentId: `pi_sim_${targetOrderId}`,
    });

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});
