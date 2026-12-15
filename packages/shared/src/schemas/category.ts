import { z } from 'zod';

export const CategoryDTOSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(120),
});
export type CategoryDTO = z.infer<typeof CategoryDTOSchema>;

export const CreateCategoryInputSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z
    .string()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});
export type CreateCategoryInput = z.infer<typeof CreateCategoryInputSchema>;
