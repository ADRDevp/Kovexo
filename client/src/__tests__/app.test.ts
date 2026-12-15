import { describe, expect, it } from 'vitest';
import { EVENT_WEIGHTS, ProductDTOSchema } from '@kovexo/shared';
import { formatPriceCents } from '../utils/format';

describe('@kovexo/client helpers', () => {
  it('formats priceCents in EUR and shares contracts with @kovexo/shared', () => {
    const formatted = formatPriceCents(24900);
    expect(formatted).toContain('249');
    expect(EVENT_WEIGHTS.ADD_TO_CART).toBe(3.0);

    const parsed = ProductDTOSchema.parse({
      id: 'p1',
      name: 'Kovexo Studio ANC Pro',
      slug: 'kovexo-studio-anc-pro',
      description: 'Auriculares inalámbricos profesionales.',
      priceCents: 24900,
      stock: 10,
      imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800',
      tags: ['audio'],
      categoryId: 'c1',
      isActive: true,
      createdAt: '2026-12-15T10:30:00.000Z',
    });
    expect(parsed.priceCents).toBe(24900);
  });
});
