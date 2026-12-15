import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { fulfillOrderPayment } from '../services/checkout.service.js';
import { verifyPayPalWebhookSignature } from '../services/paypal.service.js';
import { AppError } from '../utils/errors.js';

export const webhooksRouter = Router();

interface PayPalWebhookEvent {
  event_type?: string;
  resource?: {
    id?: string;
    custom_id?: string;
    supplementary_data?: {
      related_ids?: {
        order_id?: string;
      };
    };
  };
}

function readHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

webhooksRouter.post('/paypal', async (req, res, next) => {
  try {
    const body = req.body as PayPalWebhookEvent;

    const isValid = await verifyPayPalWebhookSignature(
      {
        authAlgo: readHeader(req.headers['paypal-auth-algo']),
        certUrl: readHeader(req.headers['paypal-cert-url']),
        transmissionId: readHeader(req.headers['paypal-transmission-id']),
        transmissionSig: readHeader(req.headers['paypal-transmission-sig']),
        transmissionTime: readHeader(req.headers['paypal-transmission-time']),
      },
      body,
    );

    if (!isValid) {
      throw new AppError(400, 'INVALID_SIGNATURE', 'Invalid PayPal webhook signature');
    }

    if (body.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
      const captureId = body.resource?.id ?? null;
      let orderId = body.resource?.custom_id ?? null;

      if (!orderId) {
        const paypalOrderId = body.resource?.supplementary_data?.related_ids?.order_id;
        if (paypalOrderId) {
          const order = await prisma.order.findUnique({
            where: { paymentSessionId: paypalOrderId },
            select: { id: true },
          });
          orderId = order?.id ?? null;
        }
      }

      if (orderId) {
        const result = await fulfillOrderPayment({
          orderId,
          paymentCaptureId: captureId,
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
