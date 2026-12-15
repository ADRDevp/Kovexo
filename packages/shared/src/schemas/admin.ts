import { z } from 'zod';

export const RevenueByDayDTOSchema = z.object({
  date: z.string().min(1),
  revenueCents: z.number().int().nonnegative(),
  ordersCount: z.number().int().nonnegative(),
});
export type RevenueByDayDTO = z.infer<typeof RevenueByDayDTOSchema>;

export const TopProductDTOSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  unitsSold: z.number().int().nonnegative(),
  revenueCents: z.number().int().nonnegative(),
});
export type TopProductDTO = z.infer<typeof TopProductDTOSchema>;

export const CategorySalesDTOSchema = z.object({
  categoryId: z.string().min(1),
  categoryName: z.string().min(1),
  revenueCents: z.number().int().nonnegative(),
  ordersCount: z.number().int().nonnegative(),
});
export type CategorySalesDTO = z.infer<typeof CategorySalesDTOSchema>;

export const LowStockProductDTOSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
  stock: z.number().int().nonnegative(),
  priceCents: z.number().int().nonnegative(),
});
export type LowStockProductDTO = z.infer<typeof LowStockProductDTOSchema>;

export const AdminMetricsDTOSchema = z.object({
  totalRevenueCents: z.number().int().nonnegative(),
  totalOrders: z.number().int().nonnegative(),
  totalCustomers: z.number().int().nonnegative(),
  activeProducts: z.number().int().nonnegative(),
  lowStockProducts: z.number().int().nonnegative(),
  lowStockItems: z.array(LowStockProductDTOSchema).default([]),
  averageOrderValueCents: z.number().int().nonnegative(),
  conversionRate: z.number().min(0).max(1),
  revenueByDay: z.array(RevenueByDayDTOSchema),
  topProducts: z.array(TopProductDTOSchema),
  categorySales: z.array(CategorySalesDTOSchema),
});
export type AdminMetricsDTO = z.infer<typeof AdminMetricsDTOSchema>;
