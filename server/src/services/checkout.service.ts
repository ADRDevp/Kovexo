import { OrderStatus, UserEventType } from '@prisma/client';
import { EVENT_WEIGHTS, type OrderDTO } from '@kovexo/shared';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { stripe } from '../lib/stripe.js';
import { clearCart, getCart } from './cart.service.js';
import { AppError } from '../utils/errors.js';
import { toOrderDTO } from '../utils/mappers.js';

export interface CheckoutSessionResult {
  orderId: string;
  sessionId: string;
  url: string;
  simulated: boolean;
}

export interface FulfillOrderResult {
  alreadyPaid: boolean;
  order: OrderDTO;
}

export function isPlaceholderStripeKey(): boolean {
  return (
    env.STRIPE_SECRET_KEY === 'sk_test_placeholder' ||
    env.STRIPE_SECRET_KEY === 'sk_test_replace_me' ||
    env.STRIPE_SECRET_KEY.includes('placeholder')
  );
}

export async function createCheckoutSession(userId: string): Promise<CheckoutSessionResult> {
  const cart = await getCart({ userId });
  if (cart.items.length === 0) {
    throw new AppError(400, 'EMPTY_CART', 'Your cart is empty');
  }

  const productIds = cart.items.map((item) => item.productId);
  const dbProducts = await prisma.product.findMany({
    where: { id: { in: productIds }, isActive: true },
  });
  const productMap = new Map(dbProducts.map((p) => [p.id, p]));

  const orderItemsInput: Array<{
    productId: string;
    name: string;
    description: string;
    imageUrl: string;
    quantity: number;
    unitPriceCents: number;
  }> = [];

  for (const item of cart.items) {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new AppError(
        404,
        'PRODUCT_NOT_FOUND',
        `Product ${item.productId} is no longer available`,
      );
    }
    if (product.stock < item.quantity) {
      throw new AppError(
        409,
        'INSUFFICIENT_STOCK',
        `Insufficient stock for ${product.name} (available: ${product.stock})`,
      );
    }
    orderItemsInput.push({
      productId: product.id,
      name: product.name,
      description: product.description,
      imageUrl: product.imageUrl,
      quantity: item.quantity,
      unitPriceCents: product.priceCents,
    });
  }

  const totalCents = orderItemsInput.reduce(
    (sum, item) => sum + item.unitPriceCents * item.quantity,
    0,
  );

  const pendingOrder = await prisma.order.create({
    data: {
      userId,
      status: OrderStatus.PENDING,
      totalCents,
      items: {
        create: orderItemsInput.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
        })),
      },
    },
  });

  if (isPlaceholderStripeKey()) {
    const simulatedSessionId = `cs_sim_${pendingOrder.id}`;
    await prisma.order.update({
      where: { id: pendingOrder.id },
      data: { stripeSessionId: simulatedSessionId },
    });
    return {
      orderId: pendingOrder.id,
      sessionId: simulatedSessionId,
      url: `${env.CLIENT_ORIGIN}/checkout/success?session_id=${simulatedSessionId}`,
      simulated: true,
    };
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    line_items: orderItemsInput.map((item) => ({
      price_data: {
        currency: 'eur',
        unit_amount: item.unitPriceCents,
        product_data: {
          name: item.name,
          description: item.description.slice(0, 200),
          images: [item.imageUrl],
        },
      },
      quantity: item.quantity,
    })),
    metadata: {
      orderId: pendingOrder.id,
      userId,
    },
    success_url: `${env.CLIENT_ORIGIN}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.CLIENT_ORIGIN}/cart`,
  });

  if (!session.url) {
    throw new AppError(502, 'STRIPE_SESSION_ERROR', 'Stripe did not return a checkout URL');
  }

  await prisma.order.update({
    where: { id: pendingOrder.id },
    data: { stripeSessionId: session.id },
  });

  return {
    orderId: pendingOrder.id,
    sessionId: session.id,
    url: session.url,
    simulated: false,
  };
}

export async function fulfillOrderPayment(params: {
  orderId: string;
  stripePaymentIntentId?: string | null;
}): Promise<FulfillOrderResult> {
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: params.orderId },
      include: {
        items: {
          include: {
            product: { include: { category: true } },
          },
        },
      },
    });

    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', `Order ${params.orderId} not found`);
    }

    if (
      order.status === OrderStatus.PAID ||
      order.status === OrderStatus.SHIPPED ||
      order.status === OrderStatus.DELIVERED
    ) {
      return {
        alreadyPaid: true,
        order: toOrderDTO(order),
      };
    }

    if (order.status === OrderStatus.CANCELLED) {
      throw new AppError(409, 'ORDER_CANCELLED', 'Cancelled orders cannot be marked as paid');
    }

    for (const item of order.items) {
      const updated = await tx.product.updateMany({
        where: {
          id: item.productId,
          stock: { gte: item.quantity },
        },
        data: {
          stock: { decrement: item.quantity },
        },
      });

      if (updated.count === 0) {
        throw new AppError(
          409,
          'INSUFFICIENT_STOCK',
          `Insufficient stock for product ${item.productId} during checkout fulfillment`,
        );
      }
    }

    const paidOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.PAID,
        stripePaymentIntentId:
          params.stripePaymentIntentId ?? order.stripePaymentIntentId ?? `pi_sim_${order.id}`,
      },
      include: {
        items: {
          include: {
            product: { include: { category: true } },
          },
        },
      },
    });

    await tx.userEvent.createMany({
      data: paidOrder.items.map((item) => ({
        userId: paidOrder.userId,
        sessionId: `checkout-${paidOrder.id}`,
        productId: item.productId,
        eventType: UserEventType.PURCHASE,
        weight: EVENT_WEIGHTS.PURCHASE,
      })),
    });

    return {
      alreadyPaid: false,
      order: toOrderDTO(paidOrder),
    };
  });

  if (!result.alreadyPaid) {
    await clearCart({ userId: result.order.userId });
  }

  return result;
}
