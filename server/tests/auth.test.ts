import 'dotenv/config';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';

const app = createApp();
const createdEmails: string[] = [];

afterAll(async () => {
  if (createdEmails.length > 0) {
    await prisma.user.deleteMany({
      where: { email: { in: createdEmails } },
    });
  }
  await prisma.$disconnect();
  redis.disconnect();
});

describe('Auth API (/api/auth)', () => {
  it('registers a customer, rejects duplicate email, logs in, and enforces auth/admin guards', async () => {
    const email = `auth.test.${Date.now()}@kovexo.dev`;
    createdEmails.push(email);

    const registerRes = await request(app).post('/api/auth/register').send({
      email,
      password: 'Password123!',
      name: 'Test Auth User',
      role: 'ADMIN',
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.accessToken).toBeTypeOf('string');
    expect(registerRes.body.user.email).toBe(email);
    expect(registerRes.body.user.role).toBe('CUSTOMER');

    const dupRes = await request(app).post('/api/auth/register').send({
      email,
      password: 'Password123!',
      name: 'Duplicate User',
    });
    expect(dupRes.status).toBe(409);

    const loginRes = await request(app).post('/api/auth/login').send({
      email,
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.accessToken).toBeTypeOf('string');

    const token: string = loginRes.body.accessToken;

    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe(email);

    const unauthRes = await request(app).get('/api/auth/me');
    expect(unauthRes.status).toBe(401);

    const forbiddenAdminRes = await request(app)
      .get('/api/admin/metrics')
      .set('Authorization', `Bearer ${token}`);
    expect(forbiddenAdminRes.status).toBe(403);
  });
});
