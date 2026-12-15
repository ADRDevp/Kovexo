import { Router } from 'express';
import type Stripe from 'stripe';
import { env } from '../config/env.js';
import { stripe } from '../lib/stripe.js';
import { fulfillOrderPayment } from '../services/checkout.service.js';
import { AppError } from '../utils/errors.js';

export const webhooksRouter = Router();

webhooksRouter.post('/stripe', async (req, res, next) => {
  try {
    const signatureHeader = req.headers['stripe-signature'];
    const signature = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
    if (!signature) {
      throw new AppError(400, 'MISSING_SIGNATURE', 'Missing stripe-signature header');
    }

    if (!Buffer.isBuffer(req.body)) {
      throw new AppError(400, 'INVALID_WEBHOOK_BODY', 'Expected raw Buffer payload');
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(req.body, signature, env.STRIPE_WEBHOOK_SECRET);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid Stripe webhook signature';
      throw new AppError(400, 'INVALID_SIGNATURE', message);
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.orderId;
      const paymentIntentId =
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : (session.payment_intent?.id ?? null);

      if (orderId) {
        const result = await fulfillOrderPayment({
          orderId,
          stripePaymentIntentId: paymentIntentId,
        });
        res.status(200).json({ received: true, alreadyPaid: result.alreadyPaid });
        return;
      }
    }

    res.status(200).json({ received: true });
  } catch (error) {
    next(error);
  }
});
