import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AdminMetricsDTO,
  CartDTO,
  CategoryDTO,
  OrderDTO,
  ProductDTO,
  RecommendationResponseDTO,
  UserDTO,
} from '@kovexo/shared';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';
import { CartProvider } from '../context/CartContext';

const CATEGORIES: CategoryDTO[] = [
  { id: 'cat_audio', name: 'Audio & Estudio', slug: 'audio-estudio' },
  { id: 'cat_gaming', name: 'Gaming & Setup', slug: 'gaming-setup' },
];

const PRODUCTS: ProductDTO[] = [
  {
    id: 'prod_1',
    name: 'Kovexo Studio ANC Pro',
    slug: 'kovexo-studio-anc-pro',
    description: 'Auriculares inalámbricos con cancelación activa de ruido híbrida.',
    priceCents: 24900,
    stock: 15,
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800',
    tags: ['audio', 'anc'],
    categoryId: 'cat_audio',
    category: CATEGORIES[0],
    isActive: true,
    createdAt: '2026-12-15T10:00:00.000Z',
  },
  {
    id: 'prod_2',
    name: 'Teclado Mecánico Kovexo Tactile 75%',
    slug: 'teclado-mecanico-kovexo-tactile-75',
    description: 'Teclado gasket-mount de aluminio CNC.',
    priceCents: 17900,
    stock: 3,
    imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=800',
    tags: ['gaming', 'teclado'],
    categoryId: 'cat_gaming',
    category: CATEGORIES[1],
    isActive: true,
    createdAt: '2026-12-15T10:00:00.000Z',
  },
];

const RECS_RESPONSE: RecommendationResponseDTO = {
  userId: null,
  sessionId: 'guest-test',
  strategy: 'COLLABORATIVE_HYBRID',
  modelVersion: '2.0.0',
  generatedAt: '2026-12-15T10:30:00.000Z',
  recommendations: [
    {
      productId: 'prod_1',
      score: 0.96,
      reason: 'Porque te interesó Micrófono Dinámico Kovexo Vox',
      product: PRODUCTS[0],
    },
  ],
};

const ADMIN_USER: UserDTO = {
  id: 'usr_admin',
  email: 'admin@kovexo.dev',
  name: 'Administrador Kovexo',
  role: 'ADMIN',
  createdAt: '2026-12-15T10:00:00.000Z',
};

const ADMIN_METRICS: AdminMetricsDTO = {
  totalRevenueCents: 1450000,
  totalOrders: 45,
  totalCustomers: 15,
  activeProducts: 24,
  lowStockProducts: 1,
  lowStockItems: [
    {
      productId: 'prod_2',
      name: 'Teclado Mecánico Kovexo Tactile 75%',
      slug: 'teclado-mecanico-kovexo-tactile-75',
      stock: 3,
      priceCents: 17900,
    },
  ],
  averageOrderValueCents: 32222,
  conversionRate: 0.18,
  revenueByDay: [
    { date: '2026-12-14', revenueCents: 120000, ordersCount: 4 },
    { date: '2026-12-15', revenueCents: 240000, ordersCount: 7 },
  ],
  topProducts: [
    {
      productId: 'prod_1',
      name: 'Kovexo Studio ANC Pro',
      unitsSold: 12,
      revenueCents: 298800,
    },
  ],
  categorySales: [
    {
      categoryId: 'cat_audio',
      categoryName: 'Audio & Estudio',
      revenueCents: 800000,
      ordersCount: 22,
    },
  ],
};

const SAMPLE_ORDERS: OrderDTO[] = [
  {
    id: 'ord_admin_001',
    userId: 'usr_1',
    status: 'PAID',
    totalCents: 24900,
    paymentSessionId: 'PAYPAL_ORDER_1',
    paymentCaptureId: 'PAYPAL_CAP_1',
    items: [
      {
        id: 'oi_1',
        orderId: 'ord_admin_001',
        productId: 'prod_1',
        quantity: 1,
        unitPriceCents: 24900,
        product: PRODUCTS[0],
      },
    ],
    createdAt: '2026-12-15T11:00:00.000Z',
  },
];

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderApp(initialPath: string): void {
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <CartProvider>
          <AppRoutes />
        </CartProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('Kovexo Storefront, Cart & Admin UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders catalog, ML recommendations badge, category filters, and updates cart drawer', async () => {
    let cartState: CartDTO = { items: [], totalItems: 0, subtotalCents: 0 };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = init?.method ?? 'GET';

      if (url.includes('/api/categories')) {
        return jsonResponse({ items: CATEGORIES });
      }
      if (url.includes('/api/recommendations/for-you')) {
        return jsonResponse(RECS_RESPONSE);
      }
      if (url.includes('/api/products')) {
        const filtered = url.includes('category=gaming-setup') ? [PRODUCTS[1]!] : PRODUCTS;
        return jsonResponse({
          items: filtered,
          pagination: { page: 1, limit: 12, total: filtered.length, totalPages: 1 },
        });
      }
      if (url.includes('/api/cart/items') && method === 'POST') {
        cartState = {
          items: [
            {
              productId: 'prod_1',
              quantity: 1,
              unitPriceCents: 24900,
              name: PRODUCTS[0]!.name,
              slug: PRODUCTS[0]!.slug,
              imageUrl: PRODUCTS[0]!.imageUrl,
              stock: PRODUCTS[0]!.stock,
              lineTotalCents: 24900,
              product: PRODUCTS[0],
            },
          ],
          totalItems: 1,
          subtotalCents: 24900,
        };
        return jsonResponse(cartState);
      }
      if (url.includes('/api/cart') && method === 'GET') {
        return jsonResponse(cartState);
      }
      if (url.includes('/api/events') && method === 'POST') {
        return jsonResponse({ accepted: true, eventType: 'ADD_TO_CART', weight: 3.0 }, 202);
      }
      return jsonResponse({});
    });

    renderApp('/');

    expect(await screen.findByText('Recomendado para ti')).toBeInTheDocument();
    expect(await screen.findByTestId('ml-strategy-badge')).toHaveTextContent('IA Colaborativa');
    expect(
      await screen.findByText('Porque te interesó Micrófono Dinámico Kovexo Vox'),
    ).toBeInTheDocument();

    // Filter by category "Gaming & Setup"
    const gamingButton = await screen.findByRole('button', { name: 'Gaming & Setup' });
    fireEvent.click(gamingButton);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([callUrl]) => String(callUrl).includes('category=gaming-setup')),
      ).toBe(true);
    });

    // Add first product to cart and verify badge + cart drawer
    const addButtons = await screen.findAllByRole('button', { name: /Añadir/i });
    fireEvent.click(addButtons[0]!);

    await waitFor(() => {
      expect(screen.getByTestId('cart-badge')).toHaveTextContent('1');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Abrir carrito' }));
    expect(await screen.findByText('Tu Carrito (1)')).toBeInTheDocument();
  });

  it('renders Admin Dashboard KPIs and retrains the ML model from the Monitor ML tab', async () => {
    window.localStorage.setItem('kovexo_access_token', 'fake-admin-jwt');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = init?.method ?? 'GET';

      if (url.includes('/api/auth/me')) {
        return jsonResponse({ user: ADMIN_USER });
      }
      if (url.includes('/api/cart')) {
        return jsonResponse({ items: [], totalItems: 0, subtotalCents: 0 });
      }
      if (url.includes('/api/admin/metrics')) {
        return jsonResponse(ADMIN_METRICS);
      }
      if (url.includes('/api/admin/orders')) {
        return jsonResponse({ items: SAMPLE_ORDERS });
      }
      if (url.includes('/api/admin/ml/status')) {
        return jsonResponse({
          service: 'kovexo-ml-service',
          status: 'ok',
          modelVersion: '2.0.0',
          isTrained: true,
          trainedAt: '2026-12-15T11:00:00.000Z',
          numProducts: 24,
          numInteractions: 366,
        });
      }
      if (url.includes('/api/admin/ml/retrain') && method === 'POST') {
        return jsonResponse({
          modelVersion: '2.0.0',
          numUsers: 15,
          numProducts: 24,
          numInteractions: 370,
          matrixSparsity: 0.6042,
          trainingDurationMs: 9.45,
          trainedAt: '2026-12-15T11:45:00.000Z',
        });
      }
      if (url.includes('/api/categories')) {
        return jsonResponse({ items: CATEGORIES });
      }
      if (url.includes('/api/products')) {
        return jsonResponse({
          items: PRODUCTS,
          pagination: { page: 1, limit: 100, total: 2, totalPages: 1 },
        });
      }
      return jsonResponse({});
    });

    renderApp('/admin');

    expect(await screen.findByText('Panel Administrativo Kovexo')).toBeInTheDocument();
    expect(await screen.findByText('Ingresos Totales')).toBeInTheDocument();
    expect(await screen.findByText('45')).toBeInTheDocument();
    expect(await screen.findByText('Teclado Mecánico Kovexo Tactile 75%')).toBeInTheDocument();

    // Switch to Monitor Motor ML tab and trigger retrain
    fireEvent.click(screen.getByRole('tab', { name: /Monitor Motor ML/i }));
    const retrainBtn = await screen.findByRole('button', { name: /Reentrenar Modelo ML Ahora/i });
    fireEvent.click(retrainBtn);

    expect(await screen.findByText('60.42%')).toBeInTheDocument();
    expect(await screen.findByText('9.45 ms')).toBeInTheDocument();
    expect(await screen.findByText('370')).toBeInTheDocument();
  });

  it('captures PayPal order automatically on CheckoutSuccessPage when ?token is present', async () => {
    window.localStorage.setItem('kovexo_access_token', 'fake-customer-jwt');

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = init?.method ?? 'GET';

      if (url.includes('/api/auth/me')) {
        return jsonResponse({
          user: {
            id: 'usr_1',
            email: 'customer1@kovexo.dev',
            name: 'Lucía Mendoza',
            role: 'CUSTOMER',
            createdAt: '2026-12-15T10:00:00.000Z',
          },
        });
      }
      if (url.includes('/api/checkout/capture') && method === 'POST') {
        return jsonResponse({
          alreadyPaid: false,
          order: SAMPLE_ORDERS[0],
        });
      }
      if (url.includes('/api/cart')) {
        return jsonResponse({ items: [], totalItems: 0, subtotalCents: 0 });
      }
      return jsonResponse({});
    });

    renderApp('/checkout/success?token=PAYPAL_ORDER_1');

    expect(await screen.findByText('¡Pedido confirmado con éxito!')).toBeInTheDocument();
    expect(await screen.findByText('PAYPAL_CAP_1')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([callUrl, opts]) =>
          String(callUrl).includes('/api/checkout/capture') && opts?.method === 'POST',
      ),
    ).toBe(true);
  });
});
