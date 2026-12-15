import { OrderStatus, UserEventType, UserRole } from '@prisma/client';
import type {
  AdminMetricsDTO,
  CategorySalesDTO,
  LowStockProductDTO,
  OrderDTO,
  RevenueByDayDTO,
  TopProductDTO,
} from '@kovexo/shared';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/errors.js';
import { toOrderDTO } from '../utils/mappers.js';

const PAID_STATUSES: OrderStatus[] = [OrderStatus.PAID, OrderStatus.SHIPPED, OrderStatus.DELIVERED];

function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function listAllOrders(): Promise<OrderDTO[]> {
  const orders = await prisma.order.findMany({
    include: {
      items: {
        include: {
          product: { include: { category: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  return orders.map(toOrderDTO);
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<OrderDTO> {
  const existing = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, 'ORDER_NOT_FOUND', `Order ${orderId} not found`);
  }

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: { status },
    include: {
      items: {
        include: {
          product: { include: { category: true } },
        },
      },
    },
  });

  return toOrderDTO(updated);
}

export async function getAdminMetrics(): Promise<AdminMetricsDTO> {
  const now = new Date();
  const startDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  startDay.setUTCDate(startDay.getUTCDate() - 13);

  const [paidOrders, totalCustomers, activeProducts, lowStockList, uniqueSessionActors] =
    await Promise.all([
      prisma.order.findMany({
        where: { status: { in: PAID_STATUSES } },
        include: {
          items: {
            include: {
              product: { include: { category: true } },
            },
          },
        },
      }),
      prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
      prisma.product.count({ where: { isActive: true } }),
      prisma.product.findMany({
        where: { isActive: true, stock: { lt: 5 } },
        select: { id: true, name: true, slug: true, stock: true, priceCents: true },
        orderBy: { stock: 'asc' },
      }),
      prisma.userEvent.findMany({
        where: { eventType: UserEventType.VIEW },
        distinct: ['sessionId'],
        select: { sessionId: true },
      }),
    ]);

  const totalOrders = paidOrders.length;
  const totalRevenueCents = paidOrders.reduce((sum, order) => sum + order.totalCents, 0);
  const averageOrderValueCents = totalOrders > 0 ? Math.round(totalRevenueCents / totalOrders) : 0;

  const viewSessionsCount = Math.max(uniqueSessionActors.length, totalOrders);
  const conversionRate =
    viewSessionsCount > 0 ? Math.min(1, Number((totalOrders / viewSessionsCount).toFixed(4))) : 0;

  const revenueDayMap = new Map<string, { revenueCents: number; ordersCount: number }>();
  for (let i = 0; i < 14; i++) {
    const day = new Date(startDay);
    day.setUTCDate(startDay.getUTCDate() + i);
    revenueDayMap.set(toDateKey(day), { revenueCents: 0, ordersCount: 0 });
  }

  const topProductMap = new Map<string, TopProductDTO>();
  const categorySalesMap = new Map<
    string,
    { categoryId: string; categoryName: string; revenueCents: number; orderIds: Set<string> }
  >();

  for (const order of paidOrders) {
    const dayKey = toDateKey(order.createdAt);
    const dayEntry = revenueDayMap.get(dayKey);
    if (dayEntry) {
      dayEntry.revenueCents += order.totalCents;
      dayEntry.ordersCount += 1;
    }

    for (const item of order.items) {
      const itemRevenue = item.quantity * item.unitPriceCents;
      const existingProduct = topProductMap.get(item.productId);
      if (existingProduct) {
        existingProduct.unitsSold += item.quantity;
        existingProduct.revenueCents += itemRevenue;
      } else {
        topProductMap.set(item.productId, {
          productId: item.productId,
          name: item.product.name,
          unitsSold: item.quantity,
          revenueCents: itemRevenue,
        });
      }

      const category = item.product.category;
      const existingCategory = categorySalesMap.get(category.id);
      if (existingCategory) {
        existingCategory.revenueCents += itemRevenue;
        existingCategory.orderIds.add(order.id);
      } else {
        categorySalesMap.set(category.id, {
          categoryId: category.id,
          categoryName: category.name,
          revenueCents: itemRevenue,
          orderIds: new Set([order.id]),
        });
      }
    }
  }

  const revenueByDay: RevenueByDayDTO[] = Array.from(revenueDayMap.entries()).map(
    ([date, stats]) => ({
      date,
      revenueCents: stats.revenueCents,
      ordersCount: stats.ordersCount,
    }),
  );

  const topProducts: TopProductDTO[] = Array.from(topProductMap.values())
    .sort((a, b) => b.revenueCents - a.revenueCents)
    .slice(0, 5);

  const categorySales: CategorySalesDTO[] = Array.from(categorySalesMap.values())
    .map((entry) => ({
      categoryId: entry.categoryId,
      categoryName: entry.categoryName,
      revenueCents: entry.revenueCents,
      ordersCount: entry.orderIds.size,
    }))
    .sort((a, b) => b.revenueCents - a.revenueCents);

  const lowStockItems: LowStockProductDTO[] = lowStockList.map((p) => ({
    productId: p.id,
    name: p.name,
    slug: p.slug,
    stock: p.stock,
    priceCents: p.priceCents,
  }));

  return {
    totalRevenueCents,
    totalOrders,
    totalCustomers,
    activeProducts,
    lowStockProducts: lowStockItems.length,
    lowStockItems,
    averageOrderValueCents,
    conversionRate,
    revenueByDay,
    topProducts,
    categorySales,
  };
}

export async function getMlServiceStatus(): Promise<unknown> {
  try {
    const response = await fetch(`${env.ML_SERVICE_URL}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) {
      return { status: 'degraded', isTrained: false };
    }
    return response.json();
  } catch {
    return { status: 'offline', isTrained: false };
  }
}

export async function retrainMlModel(): Promise<unknown> {
  const response = await fetch(`${env.ML_SERVICE_URL}/train`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new AppError(
      502,
      'ML_SERVICE_ERROR',
      `ML service responded with HTTP ${response.status}${text ? `: ${text}` : ''}`,
    );
  }

  return response.json();
}
