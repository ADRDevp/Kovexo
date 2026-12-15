import { z } from 'zod';
import { ProductDTOSchema } from './product.js';

export const RecommendationStrategySchema = z.enum([
  'COLLABORATIVE_HYBRID',
  'COLD_START_TRENDING',
  'CONTENT_BASED',
  'COLLABORATIVE_FILTERING',
  'POPULARITY_FALLBACK',
  'POPULAR_FALLBACK',
  'CATEGORY_FALLBACK',
  'HYBRID',
]);
export type RecommendationStrategy = z.infer<typeof RecommendationStrategySchema>;

export const RecommendationItemDTOSchema = z.object({
  productId: z.string().min(1),
  score: z.number().nonnegative(),
  reason: z.string().min(1),
  product: ProductDTOSchema.optional(),
});
export type RecommendationItemDTO = z.infer<typeof RecommendationItemDTOSchema>;

export const RecommendationResponseDTOSchema = z.object({
  userId: z.string().min(1).nullable(),
  sessionId: z.string().min(1).nullable(),
  strategy: RecommendationStrategySchema,
  modelVersion: z.string().min(1),
  generatedAt: z.string().datetime(),
  recommendations: z.array(RecommendationItemDTOSchema),
});
export type RecommendationResponseDTO = z.infer<typeof RecommendationResponseDTOSchema>;
