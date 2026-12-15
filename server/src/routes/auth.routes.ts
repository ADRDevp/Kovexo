import { Router } from 'express';
import { LoginInputSchema, RegisterInputSchema } from '@kovexo/shared';
import { requireAuth } from '../middleware/auth.js';
import { getUserProfile, loginUser, registerUser } from '../services/auth.service.js';
import { AppError } from '../utils/errors.js';

export const authRouter = Router();

authRouter.post('/register', async (req, res, next) => {
  try {
    const input = RegisterInputSchema.parse(req.body);
    const result = await registerUser(input);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const input = LoginInputSchema.parse(req.body);
    const result = await loginUser(input);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }
    const user = await getUserProfile(req.user.id);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
});
