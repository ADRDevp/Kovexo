import { describe, expect, it } from 'vitest';
import { EVENT_WEIGHTS } from '@kovexo/shared';
import { createApp } from '../app.js';

describe('@kovexo/server initialization', () => {
  it('creates an Express app instance and reads shared weights', () => {
    const app = createApp();
    expect(app).toBeDefined();
    expect(EVENT_WEIGHTS.PURCHASE).toBe(5.0);
  });
});
