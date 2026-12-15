import { Router } from 'express';
import { UpdateOrderStatusInputSchema } from '@kovexo/shared';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import {
  getAdminMetrics,
  getMlServiceStatus,
  listAllOrders,
  retrainMlModel,
  updateOrderStatus,
} from '../services/admin.service.js';
import { AppError } from '../utils/errors.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/orders', async (_req, res, next) => {
  try {
    const items = await listAllOrders();
    res.status(200).json({ items });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch('/orders/:id/status', async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!id) {
      throw new AppError(400, 'INVALID_ID', 'Order id is required');
    }
    const input = UpdateOrderStatusInputSchema.parse(req.body);
    const order = await updateOrderStatus(id, input.status);
    res.status(200).json({ order });
  } catch (error) {
    next(error);
  }
});

adminRouter.get('/metrics', async (_req, res, next) => {
  try {
    const metrics = await getAdminMetrics();
    res.status(200).json(metrics);
  } catch (error) {
    next(error);
  }
});

adminRouter.get('/ml/status', async (_req, res, next) => {
  try {
    const result = await getMlServiceStatus();
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/ml/retrain', async (_req, res, next) => {
  try {
    const result = await retrainMlModel();
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});
