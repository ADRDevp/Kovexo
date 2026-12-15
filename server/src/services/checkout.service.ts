import { OrderStatus, UserEventType } from '@prisma/client';
import { EVENT_WEIGHTS, type OrderDTO } from '@kovexo/shared';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/errors.js';
import { toOrderDTO } from '../utils/mappers.js';
import { clearCart, getCart } from './cart.service.js';
import { capturePayPalOrder, createPayPalOrder, isPayPalConfigured } from './paypal.service.js';

export type CheckoutSessionResult =
  | {
      mode: 'paypal';
      checkoutUrl: string;
      orderId: string;
      paypalOrderId: string;
    }
  | {
      mode: 'demo';
      orderId: string;
    };

export interface FulfillOrderResult {
  alreadyPaid: boolean;
  order: OrderDTO;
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

  if (isPayPalConfigured()) {
    const { paypalOrderId, approveUrl } = await createPayPalOrder(
      pendingOrder.id,
      totalCents,
      orderItemsInput,
    );

    await prisma.order.update({
      where: { id: pendingOrder.id },
      data: { paymentSessionId: paypalOrderId },
    });

    return {
      mode: 'paypal',
      checkoutUrl: approveUrl,
      orderId: pendingOrder.id,
      paypalOrderId,
    };
  }

  await prisma.order.update({
    where: { id: pendingOrder.id },
    data: { paymentSessionId: `demo_${pendingOrder.id}` },
  });

  return {
    mode: 'demo',
    orderId: pendingOrder.id,
  };
}

export async function captureCheckoutByPayPalToken(params: {
  token: string;
  requesterId: string;
  isAdmin: boolean;
}): Promise<FulfillOrderResult> {
  const existingOrder = await prisma.order.findUnique({
    where: { paymentSessionId: params.token },
    include: {
      items: {
        include: {
          product: { include: { category: true } },
        },
      },
    },
  });

  if (!existingOrder) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order for PayPal token was not found');
  }

  if (existingOrder.userId !== params.requesterId && !params.isAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot capture another user order');
  }

  if (
    existingOrder.status === OrderStatus.PAID ||
    existingOrder.status === OrderStatus.SHIPPED ||
    existingOrder.status === OrderStatus.DELIVERED
  ) {
    return {
      alreadyPaid: true,
      order: toOrderDTO(existingOrder),
    };
  }

  const capture = await capturePayPalOrder(params.token);
  return fulfillOrderPayment({
    orderId: existingOrder.id,
    paymentCaptureId: capture.captureId ?? `paypal_cap_${params.token}`,
  });
}

export async function fulfillOrderPayment(params: {
  orderId: string;
  paymentCaptureId?: string | null;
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
        paymentCaptureId:
          params.paymentCaptureId ?? order.paymentCaptureId ?? `demo_cap_${order.id}`,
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
