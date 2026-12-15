import { z } from 'zod';
import { CategoryDTOSchema } from './category.js';

export const ProductDTOSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(180),
  slug: z.string().min(1).max(200),
  description: z.string().min(1),
  priceCents: z.number().int().nonnegative(),
  stock: z.number().int().nonnegative(),
  imageUrl: z.string().url(),
  tags: z.array(z.string().min(1)),
  categoryId: z.string().min(1),
  category: CategoryDTOSchema.optional(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
});
export type ProductDTO = z.infer<typeof ProductDTOSchema>;

export const CreateProductInputSchema = z.object({
  name: z.string().min(2).max(180),
  slug: z
    .string()
    .min(2)
    .max(200)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().min(10).max(4000),
  priceCents: z.number().int().positive(),
  stock: z.number().int().nonnegative(),
  imageUrl: z.string().url(),
  tags: z.array(z.string().min(1).max(40)).default([]),
  categoryId: z.string().min(1),
  isActive: z.boolean().default(true),
});
export type CreateProductInput = z.infer<typeof CreateProductInputSchema>;

export const UpdateProductInputSchema = CreateProductInputSchema.partial();
export type UpdateProductInput = z.infer<typeof UpdateProductInputSchema>;

export const ProductSortSchema = z.enum(['price_asc', 'price_desc', 'newest']);
export type ProductSort = z.infer<typeof ProductSortSchema>;

export const ProductQuerySchema = z.object({
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  categorySlug: z.string().trim().optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  minPriceCents: z.coerce.number().int().nonnegative().optional(),
  maxPriceCents: z.coerce.number().int().nonnegative().optional(),
  sort: ProductSortSchema.default('newest'),
  onlyActive: z.coerce.boolean().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(24),
});
export type ProductQuery = z.infer<typeof ProductQuerySchema>;
