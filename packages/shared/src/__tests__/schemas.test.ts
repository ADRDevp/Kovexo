import { describe, expect, it } from 'vitest';
import {
  AdminMetricsDTOSchema,
  CartItemDTOSchema,
  CategoryDTOSchema,
  EVENT_WEIGHTS,
  OrderDTOSchema,
  ProductDTOSchema,
  RecommendationResponseDTOSchema,
  UserDTOSchema,
  UserEventDTOSchema,
} from '../index.js';

describe('@kovexo/shared contracts', () => {
  const now = '2026-12-15T10:30:00.000Z';

  it('defines exact ML event weights', () => {
    expect(EVENT_WEIGHTS).toEqual({
      VIEW: 1.0,
      ADD_TO_CART: 3.0,
      PURCHASE: 5.0,
    });
  });

  it('validates UserDTO and CategoryDTO', () => {
    const user = UserDTOSchema.parse({
      id: 'usr_1',
      email: 'admin@kovexo.dev',
      name: 'Kovexo Admin',
      role: 'ADMIN',
      createdAt: now,
    });
    expect(user.role).toBe('ADMIN');

    const category = CategoryDTOSchema.parse({
      id: 'cat_1',
      name: 'Audio & Estudio',
      slug: 'audio-estudio',
    });
    expect(category.slug).toBe('audio-estudio');
  });

  it('validates ProductDTO, CartItemDTO, and OrderDTO', () => {
    const product = ProductDTOSchema.parse({
      id: 'prod_1',
      name: 'Auriculares Kovexo Studio ANC',
      slug: 'auriculares-kovexo-studio-anc',
      description: 'Auriculares inalámbricos con cancelación activa de ruido híbrida.',
      priceCents: 24900,
      stock: 18,
      imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800',
      tags: ['audio', 'anc', 'wireless'],
      categoryId: 'cat_1',
      isActive: true,
      createdAt: now,
    });

    const cartItem = CartItemDTOSchema.parse({
      productId: product.id,
      quantity: 2,
      unitPriceCents: product.priceCents,
      product,
    });
    expect(cartItem.quantity).toBe(2);

    const order = OrderDTOSchema.parse({
      id: 'ord_1',
      userId: 'usr_2',
      status: 'PAID',
      totalCents: 49800,
      paymentSessionId: 'PAYPAL_ORDER_123',
      paymentCaptureId: 'PAYPAL_CAP_123',
      items: [
        {
          id: 'oi_1',
          orderId: 'ord_1',
          productId: product.id,
          quantity: 2,
          unitPriceCents: product.priceCents,
        },
      ],
      createdAt: now,
    });
    expect(order.status).toBe('PAID');
  });

  it('validates UserEventDTO, RecommendationResponseDTO, and AdminMetricsDTO', () => {
    const event = UserEventDTOSchema.parse({
      id: 'evt_1',
      userId: null,
      sessionId: 'guest-session-01',
      productId: 'prod_1',
      eventType: 'ADD_TO_CART',
      weight: EVENT_WEIGHTS.ADD_TO_CART,
      createdAt: now,
    });
    expect(event.userId).toBeNull();

    const recommendation = RecommendationResponseDTOSchema.parse({
      userId: 'usr_2',
      sessionId: null,
      strategy: 'COLLABORATIVE_FILTERING',
      modelVersion: '1.0.0',
      generatedAt: now,
      recommendations: [
        {
          productId: 'prod_2',
          score: 0.91,
          reason: 'Similar to your recent audio interactions',
        },
      ],
    });
    expect(recommendation.recommendations).toHaveLength(1);

    const metrics = AdminMetricsDTOSchema.parse({
      totalRevenueCents: 1250000,
      totalOrders: 42,
      totalCustomers: 15,
      activeProducts: 24,
      lowStockProducts: 2,
      averageOrderValueCents: 29761,
      conversionRate: 0.14,
      revenueByDay: [{ date: '2026-12-15', revenueCents: 150000, ordersCount: 5 }],
      topProducts: [
        {
          productId: 'prod_1',
          name: 'Auriculares Kovexo Studio ANC',
          unitsSold: 12,
          revenueCents: 298800,
        },
      ],
      categorySales: [
        {
          categoryId: 'cat_1',
          categoryName: 'Audio & Estudio',
          revenueCents: 450000,
          ordersCount: 15,
        },
      ],
    });
    expect(metrics.totalOrders).toBe(42);
  });

  it('rejects invalid UserEventType and negative prices', () => {
    expect(() =>
      UserEventDTOSchema.parse({
        id: 'evt_bad',
        userId: null,
        sessionId: 's1',
        productId: 'prod_1',
        eventType: 'CLICK',
        weight: 1.0,
        createdAt: now,
      }),
    ).toThrow();

    expect(() =>
      ProductDTOSchema.parse({
        id: 'prod_bad',
        name: 'Bad',
        slug: 'bad',
        description: 'Invalid negative price',
        priceCents: -100,
        stock: 1,
        imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800',
        tags: [],
        categoryId: 'cat_1',
        isActive: true,
        createdAt: now,
      }),
    ).toThrow();
  });
});
