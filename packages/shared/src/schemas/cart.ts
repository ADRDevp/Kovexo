import { z } from 'zod';
import { ProductDTOSchema } from './product.js';

export const CartItemDTOSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive(),
  unitPriceCents: z.number().int().nonnegative(),
  name: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  imageUrl: z.string().url().optional(),
  stock: z.number().int().nonnegative().optional(),
  lineTotalCents: z.number().int().nonnegative().optional(),
  product: ProductDTOSchema.optional(),
});
export type CartItemDTO = z.infer<typeof CartItemDTOSchema>;

export const CartDTOSchema = z.object({
  items: z.array(CartItemDTOSchema),
  totalItems: z.number().int().nonnegative(),
  subtotalCents: z.number().int().nonnegative(),
});
export type CartDTO = z.infer<typeof CartDTOSchema>;

export const AddCartItemInputSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive().max(99).default(1),
});
export type AddCartItemInput = z.infer<typeof AddCartItemInputSchema>;

export const UpdateCartItemInputSchema = z.object({
  quantity: z.number().int().nonnegative().max(99),
});
export type UpdateCartItemInput = z.infer<typeof UpdateCartItemInputSchema>;
