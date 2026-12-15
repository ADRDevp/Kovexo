import 'dotenv/config';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';

const app = createApp();
let createdUserId: string | null = null;
let createdOrderId: string | null = null;
let targetProductId: string | null = null;
let originalStock: number | null = null;

afterAll(async () => {
  if (createdOrderId) {
    await prisma.userEvent.deleteMany({
      where: { sessionId: `checkout-${createdOrderId}` },
    });
    await prisma.orderItem.deleteMany({
      where: { orderId: createdOrderId },
    });
    await prisma.order.deleteMany({
      where: { id: createdOrderId },
    });
  }
  if (targetProductId && originalStock !== null) {
    await prisma.product.update({
      where: { id: targetProductId },
      data: { stock: originalStock },
    });
  }
  if (createdUserId) {
    await redis.del(`cart:${createdUserId}`);
    await prisma.user.deleteMany({
      where: { id: createdUserId },
    });
  }
  await prisma.$disconnect();
  redis.disconnect();
});

describe('Checkout (PayPal / Demo) & Idempotent Order Fulfillment', () => {
  it('creates pending order from Redis cart, fulfills once via demo-confirm and PayPal webhook idempotently, decrements stock once, and clears cart', async () => {
    const email = `checkout.test.${Date.now()}@kovexo.dev`;
    const registerRes = await request(app).post('/api/auth/register').send({
      email,
      password: 'Password123!',
      name: 'Checkout Test Buyer',
    });
    expect(registerRes.status).toBe(201);
    const token: string = registerRes.body.accessToken;
    createdUserId = registerRes.body.user.id;

    const product = await prisma.product.findFirst({
      where: { isActive: true, stock: { gte: 5 } },
      orderBy: { stock: 'desc' },
    });
    expect(product).not.toBeNull();
    if (!product) {
      return;
    }

    targetProductId = product.id;
    originalStock = product.stock;

    const addRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product.id, quantity: 2 });
    expect(addRes.status).toBe(200);

    const sessionRes = await request(app)
      .post('/api/checkout/session')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(sessionRes.status).toBe(201);
    expect(sessionRes.body.mode).toBe('demo');

    const orderId: string = sessionRes.body.orderId;
    createdOrderId = orderId;

    const firstFulfill = await request(app)
      .post('/api/checkout/demo-confirm')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId });
    expect(firstFulfill.status).toBe(200);
    expect(firstFulfill.body.alreadyPaid).toBe(false);
    expect(firstFulfill.body.order.status).toBe('PAID');
    expect(firstFulfill.body.order.paymentCaptureId).toContain('demo_cap_');

    // Second demo-confirm call must be strictly idempotent
    const secondFulfill = await request(app)
      .post('/api/checkout/demo-confirm')
      .set('Authorization', `Bearer ${token}`)
      .send({ orderId });
    expect(secondFulfill.status).toBe(200);
    expect(secondFulfill.body.alreadyPaid).toBe(true);

    // Duplicate PayPal webhook PAYMENT.CAPTURE.COMPLETED must also be idempotent
    const webhookRes = await request(app)
      .post('/api/webhooks/paypal')
      .send({
        event_type: 'PAYMENT.CAPTURE.COMPLETED',
        resource: {
          id: 'PAYPAL_CAPTURE_TEST_01',
          custom_id: orderId,
        },
      });
    expect(webhookRes.status).toBe(200);
    expect(webhookRes.body.received).toBe(true);
    expect(webhookRes.body.alreadyPaid).toBe(true);

    const updatedProduct = await prisma.product.findUnique({
      where: { id: product.id },
      select: { stock: true },
    });
    expect(updatedProduct?.stock).toBe(originalStock - 2);

    const purchaseEventsCount = await prisma.userEvent.count({
      where: { sessionId: `checkout-${orderId}`, eventType: 'PURCHASE' },
    });
    expect(purchaseEventsCount).toBe(1);

    const cartAfterCheckout = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${token}`);
    expect(cartAfterCheckout.status).toBe(200);
    expect(cartAfterCheckout.body.items).toHaveLength(0);
  });
});
