import type {
  AdminMetricsDTO,
  AuthResponseDTO,
  CartDTO,
  CategoryDTO,
  CreateCategoryInput,
  CreateProductInput,
  LoginInput,
  OrderDTO,
  OrderStatus,
  ProductDTO,
  ProductSort,
  RecommendationResponseDTO,
  RegisterInput,
  UpdateProductInput,
  UserDTO,
  UserEventType,
} from '@kovexo/shared';

const ACCESS_TOKEN_KEY = 'kovexo_access_token';
const SESSION_ID_KEY = 'kovexo_session_id';

function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_URL as string | undefined;
  if (import.meta.env.DEV) {
    return '';
  }
  return (configured ?? '').replace(/\/$/, '');
}

const API_BASE = resolveApiBase();

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredAccessToken(): string | null {
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredAccessToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota / SSR errors
  }
}

export function getSessionId(): string {
  try {
    const existing = window.localStorage.getItem(SESSION_ID_KEY);
    if (existing && existing.length > 0) {
      return existing;
    }
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(SESSION_ID_KEY, created);
    return created;
  } catch {
    return 'guest-ephemeral-session';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token, signal } = options;
  const authToken = token !== undefined ? token : getStoredAccessToken();

  const headers: Record<string, string> = {
    'x-session-id': getSessionId(),
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    ...(signal ? { signal } : {}),
  });

  const contentType = response.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const errPayload = data as {
      error?: { code?: string; message?: string; details?: unknown };
      message?: string;
    } | null;
    throw new ApiError(
      response.status,
      errPayload?.error?.code ?? 'REQUEST_FAILED',
      errPayload?.error?.message ?? errPayload?.message ?? `HTTP ${response.status}`,
      errPayload?.error?.details,
    );
  }

  return data as T;
}

export interface PaginatedProductsResponse {
  items: ProductDTO[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ProductListParams {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: ProductSort;
  page?: number;
  limit?: number;
  onlyActive?: boolean;
}

export type CheckoutSessionResponse =
  | {
      mode: 'paypal';
      checkoutUrl: string;
      orderId: string;
      paypalOrderId?: string;
    }
  | {
      mode: 'demo';
      orderId: string;
    };

export interface CheckoutConfirmResponse {
  alreadyPaid: boolean;
  order: OrderDTO;
}

export interface MlStatusResponse {
  service?: string;
  status: string;
  modelVersion?: string;
  isTrained: boolean;
  trainedAt?: string | null;
  numProducts?: number;
  numInteractions?: number;
}

export interface MlTrainMetricsResponse {
  modelVersion: string;
  numUsers: number;
  numProducts: number;
  numInteractions: number;
  matrixSparsity: number;
  trainingDurationMs: number;
  trainedAt: string;
}

export const authApi = {
  login: (input: LoginInput): Promise<AuthResponseDTO> =>
    apiRequest<AuthResponseDTO>('/api/auth/login', { method: 'POST', body: input }),
  register: (input: RegisterInput): Promise<AuthResponseDTO> =>
    apiRequest<AuthResponseDTO>('/api/auth/register', { method: 'POST', body: input }),
  me: (token?: string): Promise<{ user: UserDTO }> =>
    apiRequest<{ user: UserDTO }>('/api/auth/me', { token }),
};

export const catalogApi = {
  listCategories: (): Promise<{ items: CategoryDTO[] }> =>
    apiRequest<{ items: CategoryDTO[] }>('/api/categories'),
  createCategory: (input: CreateCategoryInput): Promise<{ category: CategoryDTO }> =>
    apiRequest<{ category: CategoryDTO }>('/api/categories', { method: 'POST', body: input }),
  listProducts: (params: ProductListParams = {}): Promise<PaginatedProductsResponse> => {
    const qs = new URLSearchParams();
    if (params.search && params.search.trim()) qs.set('search', params.search.trim());
    if (params.category) qs.set('category', params.category);
    if (params.minPrice !== undefined) qs.set('minPrice', String(params.minPrice));
    if (params.maxPrice !== undefined) qs.set('maxPrice', String(params.maxPrice));
    if (params.sort) qs.set('sort', params.sort);
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.onlyActive !== undefined) qs.set('onlyActive', String(params.onlyActive));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<PaginatedProductsResponse>(`/api/products${suffix}`);
  },
  getProductBySlug: (slug: string): Promise<{ product: ProductDTO }> =>
    apiRequest<{ product: ProductDTO }>(`/api/products/${encodeURIComponent(slug)}`),
  createProduct: (input: CreateProductInput): Promise<{ product: ProductDTO }> =>
    apiRequest<{ product: ProductDTO }>('/api/products', { method: 'POST', body: input }),
  updateProduct: (id: string, input: UpdateProductInput): Promise<{ product: ProductDTO }> =>
    apiRequest<{ product: ProductDTO }>(`/api/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    }),
  deleteProduct: (id: string): Promise<{ product: ProductDTO }> =>
    apiRequest<{ product: ProductDTO }>(`/api/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};

export const cartApi = {
  getCart: (): Promise<CartDTO> => apiRequest<CartDTO>('/api/cart'),
  addItem: (productId: string, quantity = 1): Promise<CartDTO> =>
    apiRequest<CartDTO>('/api/cart/items', {
      method: 'POST',
      body: { productId, quantity },
    }),
  updateItem: (productId: string, quantity: number): Promise<CartDTO> =>
    apiRequest<CartDTO>(`/api/cart/items/${encodeURIComponent(productId)}`, {
      method: 'PATCH',
      body: { quantity },
    }),
  removeItem: (productId: string): Promise<CartDTO> =>
    apiRequest<CartDTO>(`/api/cart/items/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
    }),
  clearCart: (): Promise<CartDTO> => apiRequest<CartDTO>('/api/cart', { method: 'DELETE' }),
};

export const eventsApi = {
  trackEvent: (productId: string, eventType: UserEventType): void => {
    void apiRequest('/api/events', {
      method: 'POST',
      body: {
        sessionId: getSessionId(),
        productId,
        eventType,
      },
    }).catch(() => {
      // Non-blocking telemetry should never interrupt storefront UX
    });
  },
};

export const checkoutApi = {
  createSession: (): Promise<CheckoutSessionResponse> =>
    apiRequest<CheckoutSessionResponse>('/api/checkout/session', { method: 'POST', body: {} }),
  capturePayPal: (token: string): Promise<CheckoutConfirmResponse> =>
    apiRequest<CheckoutConfirmResponse>('/api/checkout/capture', {
      method: 'POST',
      body: { token },
    }),
  demoConfirm: (orderId: string): Promise<CheckoutConfirmResponse> =>
    apiRequest<CheckoutConfirmResponse>('/api/checkout/demo-confirm', {
      method: 'POST',
      body: { orderId },
    }),
};

export const ordersApi = {
  listMyOrders: (): Promise<{ items: OrderDTO[] }> =>
    apiRequest<{ items: OrderDTO[] }>('/api/orders/my'),
};

export const recommendationsApi = {
  getForYou: (limit = 6): Promise<RecommendationResponseDTO> =>
    apiRequest<RecommendationResponseDTO>(`/api/recommendations/for-you?limit=${limit}`),
  getSimilar: (productId: string, limit = 4): Promise<RecommendationResponseDTO> =>
    apiRequest<RecommendationResponseDTO>(
      `/api/recommendations/similar/${encodeURIComponent(productId)}?limit=${limit}`,
    ),
};

export const adminApi = {
  getMetrics: (): Promise<AdminMetricsDTO> => apiRequest<AdminMetricsDTO>('/api/admin/metrics'),
  listOrders: (): Promise<{ items: OrderDTO[] }> =>
    apiRequest<{ items: OrderDTO[] }>('/api/admin/orders'),
  updateOrderStatus: (orderId: string, status: OrderStatus): Promise<{ order: OrderDTO }> =>
    apiRequest<{ order: OrderDTO }>(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: { status },
    }),
  getMlStatus: (): Promise<MlStatusResponse> =>
    apiRequest<MlStatusResponse>('/api/admin/ml/status'),
  retrainMl: (): Promise<MlTrainMetricsResponse> =>
    apiRequest<MlTrainMetricsResponse>('/api/admin/ml/retrain', { method: 'POST', body: {} }),
};
