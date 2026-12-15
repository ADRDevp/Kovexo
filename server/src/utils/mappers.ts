import type { Category, Order, OrderItem, Product, User } from '@prisma/client';
import type { CategoryDTO, OrderDTO, OrderItemDTO, ProductDTO, UserDTO } from '@kovexo/shared';

export function toUserDTO(
  user: Pick<User, 'id' | 'email' | 'name' | 'role' | 'createdAt'>,
): UserDTO {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toCategoryDTO(category: Category): CategoryDTO {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
  };
}

export function toProductDTO(product: Product & { category?: Category }): ProductDTO {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    priceCents: product.priceCents,
    stock: product.stock,
    imageUrl: product.imageUrl,
    tags: product.tags,
    categoryId: product.categoryId,
    ...(product.category ? { category: toCategoryDTO(product.category) } : {}),
    isActive: product.isActive,
    createdAt: product.createdAt.toISOString(),
  };
}

export type OrderWithItems = Order & {
  items: Array<OrderItem & { product?: Product & { category?: Category } }>;
};

export function toOrderItemDTO(
  item: OrderItem & { product?: Product & { category?: Category } },
): OrderItemDTO {
  return {
    id: item.id,
    orderId: item.orderId,
    productId: item.productId,
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents,
    ...(item.product ? { product: toProductDTO(item.product) } : {}),
  };
}

export function toOrderDTO(order: OrderWithItems): OrderDTO {
  return {
    id: order.id,
    userId: order.userId,
    status: order.status,
    totalCents: order.totalCents,
    stripeSessionId: order.stripeSessionId,
    stripePaymentIntentId: order.stripePaymentIntentId,
    items: order.items.map(toOrderItemDTO),
    createdAt: order.createdAt.toISOString(),
  };
}
