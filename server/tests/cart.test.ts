import 'dotenv/config';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';

const app = createApp();
const guestSessionId = `test-guest-cart-${Date.now()}`;

afterAll(async () => {
  await redis.del(`cart:guest:${guestSessionId}`);
  await prisma.$disconnect();
  redis.disconnect();
});

describe('Redis Cart API (/api/cart)', () => {
  it('supports guest cart CRUD, validates stock limits, sets 7-day TTL, and clears cart', async () => {
    const product = await prisma.product.findFirst({
      where: { isActive: true, stock: { gte: 2 } },
      orderBy: { stock: 'asc' },
    });
    expect(product).not.toBeNull();
    if (!product) {
      return;
    }

    const addRes = await request(app)
      .post('/api/cart/items')
      .set('x-session-id', guestSessionId)
      .send({ productId: product.id, quantity: 2 });

    expect(addRes.status).toBe(200);
    expect(addRes.body.totalItems).toBe(2);
    expect(addRes.body.subtotalCents).toBe(product.priceCents * 2);
    expect(addRes.body.items[0].name).toBe(product.name);

    const ttl = await redis.ttl(`cart:guest:${guestSessionId}`);
    expect(ttl).toBeGreaterThan(60 * 60 * 24 * 6);

    const overStockRes = await request(app)
      .patch(`/api/cart/items/${product.id}`)
      .set('x-session-id', guestSessionId)
      .send({ quantity: product.stock + 50 });
    expect(overStockRes.status).toBe(409);

    const patchRes = await request(app)
      .patch(`/api/cart/items/${product.id}`)
      .set('x-session-id', guestSessionId)
      .send({ quantity: 1 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.totalItems).toBe(1);

    const deleteItemRes = await request(app)
      .delete(`/api/cart/items/${product.id}`)
      .set('x-session-id', guestSessionId);
    expect(deleteItemRes.status).toBe(200);
    expect(deleteItemRes.body.items).toHaveLength(0);
  });
});
