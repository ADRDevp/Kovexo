import type { CartDTO, CartItemDTO } from '@kovexo/shared';
import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';
import { AppError } from '../utils/errors.js';
import { toProductDTO } from '../utils/mappers.js';

export const CART_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface CartActor {
  userId?: string;
  sessionId?: string;
}

export function resolveCartKey(actor: CartActor): string {
  if (actor.userId) {
    return `cart:${actor.userId}`;
  }
  if (actor.sessionId && actor.sessionId.trim().length > 0) {
    return `cart:guest:${actor.sessionId.trim()}`;
  }
  throw new AppError(
    400,
    'MISSING_CART_IDENTITY',
    'Provide an Authorization bearer token or x-session-id header for guest cart',
  );
}

async function assertProductAvailable(productId: string, requestedQuantity: number): Promise<void> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, name: true, isActive: true, stock: true },
  });

  if (!product || !product.isActive) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product is not available');
  }

  if (product.stock < requestedQuantity) {
    throw new AppError(
      409,
      'INSUFFICIENT_STOCK',
      `Only ${product.stock} unit(s) available for ${product.name}`,
      { availableStock: product.stock, requestedQuantity },
    );
  }
}

export async function getCart(actor: CartActor): Promise<CartDTO> {
  const key = resolveCartKey(actor);
  const rawEntries = await redis.hgetall(key);
  const productIds = Object.keys(rawEntries);

  if (productIds.length === 0) {
    return { items: [], totalItems: 0, subtotalCents: 0 };
  }

  const products = await prisma.product.findMany({
    where: {
      id: { in: productIds },
      isActive: true,
    },
    include: { category: true },
  });

  const productById = new Map(products.map((product) => [product.id, product]));
  const items: CartItemDTO[] = [];
  const staleIds: string[] = [];

  for (const productId of productIds) {
    const rawQty = rawEntries[productId];
    const parsedQty = rawQty ? Number.parseInt(rawQty, 10) : 0;
    const product = productById.get(productId);

    if (!product || !Number.isFinite(parsedQty) || parsedQty <= 0) {
      staleIds.push(productId);
      continue;
    }

    const quantity = Math.min(parsedQty, product.stock);
    if (quantity <= 0) {
      staleIds.push(productId);
      continue;
    }

    if (quantity !== parsedQty) {
      await redis.hset(key, productId, String(quantity));
    }

    const lineTotalCents = product.priceCents * quantity;
    items.push({
      productId: product.id,
      quantity,
      unitPriceCents: product.priceCents,
      name: product.name,
      slug: product.slug,
      imageUrl: product.imageUrl,
      stock: product.stock,
      lineTotalCents,
      product: toProductDTO(product),
    });
  }

  if (staleIds.length > 0) {
    await redis.hdel(key, ...staleIds);
  }

  if (items.length > 0) {
    await redis.expire(key, CART_TTL_SECONDS);
  }

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalCents = items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);

  return { items, totalItems, subtotalCents };
}

export async function addCartItem(
  actor: CartActor,
  productId: string,
  quantityToAdd: number,
): Promise<CartDTO> {
  const key = resolveCartKey(actor);
  const existingRaw = await redis.hget(key, productId);
  const existingQty = existingRaw ? Number.parseInt(existingRaw, 10) : 0;
  const nextQuantity =
    (Number.isFinite(existingQty) && existingQty > 0 ? existingQty : 0) + quantityToAdd;

  await assertProductAvailable(productId, nextQuantity);
  await redis.hset(key, productId, String(nextQuantity));
  await redis.expire(key, CART_TTL_SECONDS);

  return getCart(actor);
}

export async function updateCartItemQuantity(
  actor: CartActor,
  productId: string,
  quantity: number,
): Promise<CartDTO> {
  const key = resolveCartKey(actor);

  if (quantity <= 0) {
    await redis.hdel(key, productId);
    return getCart(actor);
  }

  await assertProductAvailable(productId, quantity);
  await redis.hset(key, productId, String(quantity));
  await redis.expire(key, CART_TTL_SECONDS);

  return getCart(actor);
}

export async function removeCartItem(actor: CartActor, productId: string): Promise<CartDTO> {
  const key = resolveCartKey(actor);
  await redis.hdel(key, productId);
  return getCart(actor);
}

export async function clearCart(actor: CartActor): Promise<CartDTO> {
  const key = resolveCartKey(actor);
  await redis.del(key);
  return { items: [], totalItems: 0, subtotalCents: 0 };
}
