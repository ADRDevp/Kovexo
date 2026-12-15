import { Router } from 'express';
import { CreateCategoryInputSchema } from '@kovexo/shared';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { createCategory, listCategories } from '../services/catalog.service.js';

export const categoriesRouter = Router();

categoriesRouter.get('/', async (_req, res, next) => {
  try {
    const items = await listCategories();
    res.status(200).json({ items });
  } catch (error) {
    next(error);
  }
});

categoriesRouter.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const input = CreateCategoryInputSchema.parse(req.body);
    const category = await createCategory(input);
    res.status(201).json({ category });
  } catch (error) {
    next(error);
  }
});
