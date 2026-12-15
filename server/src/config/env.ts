import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@localhost:5433/kovexo?schema=public'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6380'),
  JWT_SECRET: z.string().min(1).default('dev-jwt-secret-change-in-production'),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),
  STRIPE_SECRET_KEY: z.string().min(1).default('sk_test_placeholder'),
  STRIPE_WEBHOOK_SECRET: z.string().min(1).default('whsec_placeholder'),
  ML_SERVICE_URL: z.string().url().default('http://localhost:8000'),
  CLIENT_ORIGIN: z.string().url().optional(),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
});

const parsed = EnvSchema.parse(process.env);

export const env = {
  ...parsed,
  CLIENT_ORIGIN: parsed.CLIENT_ORIGIN ?? parsed.CLIENT_URL,
} as const;

export type EnvConfig = typeof env;
