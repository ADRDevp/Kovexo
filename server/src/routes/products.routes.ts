import { Router } from 'express';
import {
  CreateProductInputSchema,
  ProductQuerySchema,
  UpdateProductInputSchema,
} from '@kovexo/shared';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import {
  createProduct,
  getActiveProductBySlug,
  listProducts,
  softDeleteProduct,
  updateProduct,
} from '../services/catalog.service.js';
import { AppError } from '../utils/errors.js';

export const productsRouter = Router();

productsRouter.get('/', async (req, res, next) => {
  try {
    const query = ProductQuerySchema.parse(req.query);
    const result = await listProducts(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

productsRouter.get('/:slug', async (req, res, next) => {
  try {
    const slug = req.params.slug;
    if (!slug) {
      throw new AppError(400, 'INVALID_SLUG', 'Product slug is required');
    }
    const product = await getActiveProductBySlug(slug);
    res.status(200).json({ product });
  } catch (error) {
    next(error);
  }
});

productsRouter.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const input = CreateProductInputSchema.parse(req.body);
    const product = await createProduct(input);
    res.status(201).json({ product });
  } catch (error) {
    next(error);
  }
});

productsRouter.patch('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!id) {
      throw new AppError(400, 'INVALID_ID', 'Product id is required');
    }
    const input = UpdateProductInputSchema.parse(req.body);
    const product = await updateProduct(id, input);
    res.status(200).json({ product });
  } catch (error) {
    next(error);
  }
});

productsRouter.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!id) {
      throw new AppError(400, 'INVALID_ID', 'Product id is required');
    }
    const product = await softDeleteProduct(id);
    res.status(200).json({ product });
  } catch (error) {
    next(error);
  }
});
