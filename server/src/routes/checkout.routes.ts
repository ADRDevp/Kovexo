import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import {
  captureCheckoutByPayPalToken,
  createCheckoutSession,
  fulfillOrderPayment,
} from '../services/checkout.service.js';
import { AppError } from '../utils/errors.js';

export const checkoutRouter = Router();

const CaptureSchema = z.object({
  token: z.string().min(1),
});

const DemoConfirmSchema = z.object({
  orderId: z.string().min(1),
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

checkoutRouter.post('/capture', requireAuth, async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }
    const { token } = CaptureSchema.parse(req.body);
    const result = await captureCheckoutByPayPalToken({
      token,
      requesterId: req.user.id,
      isAdmin: req.user.role === 'ADMIN',
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

checkoutRouter.post('/demo-confirm', requireAuth, async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }
    const { orderId } = DemoConfirmSchema.parse(req.body);

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, userId: true },
    });

    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    if (order.userId !== req.user.id && req.user.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'You cannot confirm another user order');
    }

    const result = await fulfillOrderPayment({
      orderId: order.id,
      paymentCaptureId: `demo_cap_${order.id}`,
    });

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});
