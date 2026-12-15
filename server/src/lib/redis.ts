import { Redis } from 'ioredis';
import { env } from '../config/env.js';

export function createRedisClient(): Redis {
  const client = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
  });

  client.on('error', (error: Error) => {
    if (env.NODE_ENV !== 'test') {
      console.warn('[Redis] Connection warning:', error.message);
    }
  });

  return client;
}

export const redis = createRedisClient();
