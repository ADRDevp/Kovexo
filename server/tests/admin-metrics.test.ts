import 'dotenv/config';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { AdminMetricsDTOSchema } from '@kovexo/shared';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';

const app = createApp();

afterAll(async () => {
  await prisma.$disconnect();
  redis.disconnect();
});

describe('Admin Metrics & Recommendations API', () => {
  it('returns valid AdminMetricsDTO for admin@kovexo.dev and recommendations fallback', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'admin@kovexo.dev',
      password: 'Admin123!',
    });
    expect(loginRes.status).toBe(200);
    const adminToken: string = loginRes.body.accessToken;

    const metricsRes = await request(app)
      .get('/api/admin/metrics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(metricsRes.status).toBe(200);

    const parsed = AdminMetricsDTOSchema.parse(metricsRes.body);
    expect(parsed.totalOrders).toBeGreaterThanOrEqual(45);
    expect(parsed.totalRevenueCents).toBeGreaterThan(0);
    expect(parsed.revenueByDay).toHaveLength(14);
    expect(parsed.lowStockItems).toBeInstanceOf(Array);

    const guestRecsRes = await request(app).get('/api/recommendations/for-you?limit=4');
    expect(guestRecsRes.status).toBe(200);
    expect(guestRecsRes.body.strategy).toBe('POPULAR_FALLBACK');
    expect(guestRecsRes.body.recommendations.length).toBeGreaterThan(0);
    expect(guestRecsRes.body.recommendations[0].product).toBeDefined();
  });
});
