import type { Prisma } from '@prisma/client';
import type {
  CategoryDTO,
  CreateCategoryInput,
  CreateProductInput,
  ProductDTO,
  ProductQuery,
  UpdateProductInput,
} from '@kovexo/shared';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/errors.js';
import { toCategoryDTO, toProductDTO } from '../utils/mappers.js';

export interface PaginatedProductsResult {
  items: ProductDTO[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function listCategories(): Promise<CategoryDTO[]> {
  const categories = await prisma.category.findMany({
    orderBy: { name: 'asc' },
  });
  return categories.map(toCategoryDTO);
}

export async function createCategory(input: CreateCategoryInput): Promise<CategoryDTO> {
  const created = await prisma.category.create({
    data: {
      name: input.name.trim(),
      slug: input.slug.trim(),
    },
  });
  return toCategoryDTO(created);
}

export async function listProducts(query: ProductQuery): Promise<PaginatedProductsResult> {
  const categoryFilter = query.category ?? query.categorySlug;
  const minPrice = query.minPrice ?? query.minPriceCents;
  const maxPrice = query.maxPrice ?? query.maxPriceCents;

  const where: Prisma.ProductWhereInput = {
    isActive: query.onlyActive ?? true,
  };

  if (query.search) {
    const term = query.search.trim();
    where.OR = [
      { name: { contains: term, mode: 'insensitive' } },
      { description: { contains: term, mode: 'insensitive' } },
      { tags: { has: term.toLowerCase() } },
    ];
  }

  if (categoryFilter) {
    where.category = {
      OR: [{ slug: categoryFilter }, { id: categoryFilter }],
    };
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    where.priceCents = {
      ...(minPrice !== undefined ? { gte: minPrice } : {}),
      ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
    };
  }

  let orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: 'desc' };
  if (query.sort === 'price_asc') {
    orderBy = { priceCents: 'asc' };
  } else if (query.sort === 'price_desc') {
    orderBy = { priceCents: 'desc' };
  }

  const skip = (query.page - 1) * query.limit;

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      include: { category: true },
      orderBy,
      skip,
      take: query.limit,
    }),
  ]);

  return {
    items: products.map(toProductDTO),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getActiveProductBySlug(slug: string): Promise<ProductDTO> {
  const product = await prisma.product.findFirst({
    where: {
      slug,
      isActive: true,
    },
    include: { category: true },
  });

  if (!product) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', `Active product "${slug}" was not found`);
  }

  return toProductDTO(product);
}

export async function createProduct(input: CreateProductInput): Promise<ProductDTO> {
  const category = await prisma.category.findUnique({
    where: { id: input.categoryId },
    select: { id: true },
  });
  if (!category) {
    throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Target category does not exist');
  }

  const created = await prisma.product.create({
    data: {
      name: input.name.trim(),
      slug: input.slug.trim(),
      description: input.description.trim(),
      priceCents: input.priceCents,
      stock: input.stock,
      imageUrl: input.imageUrl,
      tags: input.tags,
      categoryId: input.categoryId,
      isActive: input.isActive,
    },
    include: { category: true },
  });

  return toProductDTO(created);
}

export async function updateProduct(id: string, input: UpdateProductInput): Promise<ProductDTO> {
  const existing = await prisma.product.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  }

  if (input.categoryId) {
    const category = await prisma.category.findUnique({
      where: { id: input.categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Target category does not exist');
    }
  }

  const updated = await prisma.product.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.slug !== undefined ? { slug: input.slug.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
      ...(input.stock !== undefined ? { stock: input.stock } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    include: { category: true },
  });

  return toProductDTO(updated);
}

export async function softDeleteProduct(id: string): Promise<ProductDTO> {
  const existing = await prisma.product.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  }

  const archived = await prisma.product.update({
    where: { id },
    data: { isActive: false },
    include: { category: true },
  });

  return toProductDTO(archived);
}
