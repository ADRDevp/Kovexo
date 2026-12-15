import { Router, type Request } from 'express';
import { AddCartItemInputSchema, UpdateCartItemInputSchema } from '@kovexo/shared';
import { optionalAuth } from '../middleware/auth.js';
import {
  addCartItem,
  clearCart,
  getCart,
  removeCartItem,
  updateCartItemQuantity,
  type CartActor,
} from '../services/cart.service.js';
import { AppError } from '../utils/errors.js';

export const cartRouter = Router();

cartRouter.use(optionalAuth);

function extractActor(req: Request): CartActor {
  const headerSession = req.headers['x-session-id'];
  const sessionId = Array.isArray(headerSession) ? headerSession[0] : headerSession;
  return {
    ...(req.user ? { userId: req.user.id } : {}),
    ...(sessionId ? { sessionId } : {}),
  };
}

cartRouter.get('/', async (req, res, next) => {
  try {
    const cart = await getCart(extractActor(req));
    res.status(200).json(cart);
  } catch (error) {
    next(error);
  }
});

cartRouter.post('/items', async (req, res, next) => {
  try {
    const input = AddCartItemInputSchema.parse(req.body);
    const cart = await addCartItem(extractActor(req), input.productId, input.quantity);
    res.status(200).json(cart);
  } catch (error) {
    next(error);
  }
});

cartRouter.patch('/items/:productId', async (req, res, next) => {
  try {
    const productId = req.params.productId;
    if (!productId) {
      throw new AppError(400, 'INVALID_PRODUCT_ID', 'productId parameter is required');
    }
    const input = UpdateCartItemInputSchema.parse(req.body);
    const cart = await updateCartItemQuantity(extractActor(req), productId, input.quantity);
    res.status(200).json(cart);
  } catch (error) {
    next(error);
  }
});

cartRouter.delete('/items/:productId', async (req, res, next) => {
  try {
    const productId = req.params.productId;
    if (!productId) {
      throw new AppError(400, 'INVALID_PRODUCT_ID', 'productId parameter is required');
    }
    const cart = await removeCartItem(extractActor(req), productId);
    res.status(200).json(cart);
  } catch (error) {
    next(error);
  }
});

cartRouter.delete('/', async (req, res, next) => {
  try {
    const cart = await clearCart(extractActor(req));
    res.status(200).json(cart);
  } catch (error) {
    next(error);
  }
});
