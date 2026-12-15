import type {
  RecommendationItemDTO,
  RecommendationResponseDTO,
  RecommendationStrategy,
} from '@kovexo/shared';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/errors.js';
import { toProductDTO } from '../utils/mappers.js';

interface MlServiceItem {
  productId: string;
  score: number;
  reason?: string;
}

interface MlServiceResponse {
  strategy?: RecommendationStrategy;
  modelVersion?: string;
  generatedAt?: string;
  recommendations?: MlServiceItem[];
}

async function enrichRecommendationItems(
  items: MlServiceItem[],
  defaultReason: string,
): Promise<RecommendationItemDTO[]> {
  if (items.length === 0) {
    return [];
  }

  const productIds = items.map((item) => item.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, isActive: true },
    include: { category: true },
  });
  const productMap = new Map(products.map((product) => [product.id, product]));

  const enriched: RecommendationItemDTO[] = [];
  for (const item of items) {
    const product = productMap.get(item.productId);
    if (!product) {
      continue;
    }
    enriched.push({
      productId: item.productId,
      score: Math.max(0, item.score),
      reason: item.reason ?? defaultReason,
      product: toProductDTO(product),
    });
  }
  return enriched;
}

async function getPopularFallbackRecommendations(
  userId: string | null,
  sessionId: string | null,
  limit: number,
): Promise<RecommendationResponseDTO> {
  const aggregated = await prisma.userEvent.groupBy({
    by: ['productId'],
    _sum: { weight: true },
    orderBy: { _sum: { weight: 'desc' } },
    take: limit * 2,
  });

  const rankedIds = aggregated.map((row) => row.productId);
  const products = await prisma.product.findMany({
    where: {
      isActive: true,
      ...(rankedIds.length > 0 ? { id: { in: rankedIds } } : {}),
    },
    include: { category: true },
    take: limit * 2,
  });

  const productMap = new Map(products.map((product) => [product.id, product]));
  const items: RecommendationItemDTO[] = [];

  if (aggregated.length > 0) {
    const maxWeight = Math.max(aggregated[0]?._sum.weight ?? 1, 1);
    for (const row of aggregated) {
      const product = productMap.get(row.productId);
      if (!product) {
        continue;
      }
      const weightSum = row._sum.weight ?? 0;
      items.push({
        productId: product.id,
        score: Number((weightSum / maxWeight).toFixed(4)),
        reason: 'Productos más populares e interactuados en Kovexo',
        product: toProductDTO(product),
      });
      if (items.length >= limit) {
        break;
      }
    }
  }

  if (items.length < limit) {
    const existingIds = new Set(items.map((item) => item.productId));
    const extraProducts = await prisma.product.findMany({
      where: {
        isActive: true,
        id: { notIn: Array.from(existingIds) },
      },
      include: { category: true },
      orderBy: { createdAt: 'desc' },
      take: limit - items.length,
    });

    for (const product of extraProducts) {
      items.push({
        productId: product.id,
        score: 0.5,
        reason: 'Destacados del catálogo Kovexo',
        product: toProductDTO(product),
      });
    }
  }

  return {
    userId,
    sessionId,
    strategy: 'POPULAR_FALLBACK',
    modelVersion: 'fallback-1.0.0',
    generatedAt: new Date().toISOString(),
    recommendations: items,
  };
}

export async function getRecommendationsForUser(params: {
  userId: string | null;
  sessionId: string | null;
  limit: number;
}): Promise<RecommendationResponseDTO> {
  const { userId, sessionId, limit } = params;

  if (!userId) {
    return getPopularFallbackRecommendations(null, sessionId, limit);
  }

  try {
    const url = `${env.ML_SERVICE_URL}/recommendations/user/${encodeURIComponent(userId)}?limit=${limit}`;
    const response = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(3000),
    });

    if (response.ok) {
      const payload = (await response.json()) as MlServiceResponse;
      const enriched = await enrichRecommendationItems(
        payload.recommendations ?? [],
        'Recomendado según tus interacciones previas',
      );
      if (enriched.length > 0) {
        return {
          userId,
          sessionId,
          strategy: payload.strategy ?? 'COLLABORATIVE_FILTERING',
          modelVersion: payload.modelVersion ?? '1.0.0',
          generatedAt: payload.generatedAt ?? new Date().toISOString(),
          recommendations: enriched.slice(0, limit),
        };
      }
    }
  } catch {
    // Graceful fallback when ml-service is unreachable or times out
  }

  return getPopularFallbackRecommendations(userId, sessionId, limit);
}

export async function getSimilarRecommendations(params: {
  productId: string;
  limit: number;
}): Promise<RecommendationResponseDTO> {
  const { productId, limit } = params;

  const anchorProduct = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, categoryId: true, isActive: true },
  });

  if (!anchorProduct || !anchorProduct.isActive) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Anchor product was not found');
  }

  try {
    const url = `${env.ML_SERVICE_URL}/recommendations/similar/${encodeURIComponent(productId)}?limit=${limit}`;
    const response = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(3000),
    });

    if (response.ok) {
      const payload = (await response.json()) as MlServiceResponse;
      const filtered = (payload.recommendations ?? []).filter(
        (item) => item.productId !== productId,
      );
      const enriched = await enrichRecommendationItems(
        filtered,
        'Productos comprados o vistos juntos frecuentemente',
      );
      if (enriched.length > 0) {
        return {
          userId: null,
          sessionId: null,
          strategy: payload.strategy ?? 'COLLABORATIVE_FILTERING',
          modelVersion: payload.modelVersion ?? '1.0.0',
          generatedAt: payload.generatedAt ?? new Date().toISOString(),
          recommendations: enriched.slice(0, limit),
        };
      }
    }
  } catch {
    // Graceful fallback by category when ml-service is unreachable
  }

  const categoryPeers = await prisma.product.findMany({
    where: {
      isActive: true,
      categoryId: anchorProduct.categoryId,
      id: { not: productId },
    },
    include: { category: true },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  return {
    userId: null,
    sessionId: null,
    strategy: 'CATEGORY_FALLBACK',
    modelVersion: 'fallback-1.0.0',
    generatedAt: new Date().toISOString(),
    recommendations: categoryPeers.map((product, index) => ({
      productId: product.id,
      score: Number(Math.max(0.4, 0.9 - index * 0.08).toFixed(4)),
      reason: 'Productos de la misma categoría',
      product: toProductDTO(product),
    })),
  };
}
