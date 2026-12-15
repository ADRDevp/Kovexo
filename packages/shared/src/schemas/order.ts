import { z } from 'zod';
import { ProductDTOSchema } from './product.js';

export const OrderStatusSchema = z.enum(['PENDING', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED']);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const OrderItemDTOSchema = z.object({
  id: z.string().min(1),
  orderId: z.string().min(1),
  productId: z.string().min(1),
  quantity: z.number().int().positive(),
  unitPriceCents: z.number().int().nonnegative(),
  product: ProductDTOSchema.optional(),
});
export type OrderItemDTO = z.infer<typeof OrderItemDTOSchema>;

export const OrderDTOSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  status: OrderStatusSchema,
  totalCents: z.number().int().nonnegative(),
  stripeSessionId: z.string().nullable(),
  stripePaymentIntentId: z.string().nullable(),
  items: z.array(OrderItemDTOSchema),
  createdAt: z.string().datetime(),
});
export type OrderDTO = z.infer<typeof OrderDTOSchema>;

export const CreateOrderInputSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive().max(99),
      }),
    )
    .min(1),
});
export type CreateOrderInput = z.infer<typeof CreateOrderInputSchema>;

export const UpdateOrderStatusInputSchema = z.object({
  status: OrderStatusSchema,
});
export type UpdateOrderStatusInput = z.infer<typeof UpdateOrderStatusInputSchema>;
