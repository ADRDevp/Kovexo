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
  ADMIN_EMAIL: z.string().email().default('admin@kovexo.dev'),
  ADMIN_PASSWORD: z.string().min(8).default('Admin123!'),
  PAYPAL_CLIENT_ID: z.string().default(''),
  PAYPAL_CLIENT_SECRET: z.string().default(''),
  PAYPAL_API_BASE: z.string().url().default('https://api-m.sandbox.paypal.com'),
  PAYPAL_WEBHOOK_ID: z.string().default(''),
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
