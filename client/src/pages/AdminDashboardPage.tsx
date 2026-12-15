import { useCallback, useEffect, useState, type FormEvent, type JSX } from 'react';
import { Link, Navigate } from 'react-router-dom';
import type {
  AdminMetricsDTO,
  CategoryDTO,
  OrderDTO,
  OrderStatus,
  ProductDTO,
} from '@kovexo/shared';
import {
  AlertTriangle,
  BarChart3,
  Box,
  Cpu,
  DollarSign,
  Edit3,
  PackageCheck,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  adminApi,
  ApiError,
  catalogApi,
  type MlStatusResponse,
  type MlTrainMetricsResponse,
} from '../lib/api';
import {
  formatDateTime,
  formatPriceCents,
  formatShortDate,
  getOrderStatusBadge,
} from '../utils/format';

type AdminTab = 'analytics' | 'catalog' | 'orders' | 'ml';

const ORDER_STATUS_OPTIONS: readonly OrderStatus[] = [
  'PENDING',
  'PAID',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
];

interface ProductFormState {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  priceEur: string;
  stock: string;
  imageUrl: string;
  tags: string;
  categoryId: string;
}

const EMPTY_FORM: ProductFormState = {
  id: null,
  name: '',
  slug: '',
  description: '',
  priceEur: '99.00',
  stock: '15',
  imageUrl:
    'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
  tags: 'tech, kovexo',
  categoryId: '',
};

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function AdminDashboardPage(): JSX.Element {
  const { user, isAdmin, isLoading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');

  const [metrics, setMetrics] = useState<AdminMetricsDTO | null>(null);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [mlStatus, setMlStatus] = useState<MlStatusResponse | null>(null);
  const [mlTrainMetrics, setMlTrainMetrics] = useState<MlTrainMetricsResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [retraining, setRetraining] = useState(false);

  // Quick inline edits for stock & price in catalog table
  const [quickEdits, setQuickEdits] = useState<Record<string, { stock: string; priceEur: string }>>(
    {},
  );
  const [savingProductId, setSavingProductId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Create / Edit Product Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [formState, setFormState] = useState<ProductFormState>(EMPTY_FORM);
  const [submittingForm, setSubmittingForm] = useState(false);

  const loadDashboardData = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const [metricsRes, productsRes, categoriesRes, ordersRes, mlStatusRes] = await Promise.all([
        adminApi.getMetrics(),
        catalogApi.listProducts({ limit: 100 }),
        catalogApi.listCategories(),
        adminApi.listOrders(),
        adminApi.getMlStatus().catch(() => ({ status: 'offline', isTrained: false })),
      ]);

      setMetrics(metricsRes);
      setProducts(productsRes.items);
      setCategories(categoriesRes.items);
      setOrders(ordersRes.items);
      setMlStatus(mlStatusRes);

      const initialEdits: Record<string, { stock: string; priceEur: string }> = {};
      for (const p of productsRes.items) {
        initialEdits[p.id] = {
          stock: String(p.stock),
          priceEur: (p.priceCents / 100).toFixed(2),
        };
      }
      setQuickEdits(initialEdits);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Error cargando datos del panel admin',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && isAdmin) {
      void loadDashboardData();
    }
  }, [authLoading, isAdmin, loadDashboardData]);

  if (!authLoading && !user) {
    return <Navigate to="/login?redirect=/admin" replace />;
  }

  if (!authLoading && !isAdmin) {
    return (
      <div className="mx-auto max-w-lg py-12">
        <div className="rounded-2xl border border-rose-500/40 bg-kovexo-surface p-8 text-center">
          <ShieldAlert className="mx-auto h-12 w-12 text-rose-400" />
          <h1 className="mt-4 text-xl font-bold text-white">Acceso restringido</h1>
          <p className="mt-2 text-sm text-slate-400">
            Esta sección requiere privilegios de administrador (`ADMIN`).
          </p>
          <Link
            to="/"
            className="mt-5 inline-block rounded-xl bg-kovexo-indigo px-5 py-2.5 text-sm font-semibold text-white"
          >
            Volver al catálogo
          </Link>
        </div>
      </div>
    );
  }

  const openCreateModal = (): void => {
    setFormState({
      ...EMPTY_FORM,
      categoryId: categories[0]?.id ?? '',
    });
    setModalOpen(true);
  };

  const openEditModal = (product: ProductDTO): void => {
    setFormState({
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      priceEur: (product.priceCents / 100).toFixed(2),
      stock: String(product.stock),
      imageUrl: product.imageUrl,
      tags: product.tags.join(', '),
      categoryId: product.categoryId,
    });
    setModalOpen(true);
  };

  const handleSaveModal = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setSubmittingForm(true);
    setFeedback(null);

    const priceCents = Math.round(Number(formState.priceEur) * 100);
    const stock = Number.parseInt(formState.stock, 10);
    const tags = formState.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      if (formState.id) {
        await catalogApi.updateProduct(formState.id, {
          name: formState.name.trim(),
          slug: formState.slug.trim(),
          description: formState.description.trim(),
          priceCents,
          stock,
          imageUrl: formState.imageUrl.trim(),
          tags,
          categoryId: formState.categoryId,
        });
        setFeedback({
          type: 'ok',
          text: `Producto "${formState.name}" actualizado correctamente.`,
        });
      } else {
        await catalogApi.createProduct({
          name: formState.name.trim(),
          slug: formState.slug.trim() || slugify(formState.name),
          description: formState.description.trim(),
          priceCents,
          stock,
          imageUrl: formState.imageUrl.trim(),
          tags,
          categoryId: formState.categoryId,
          isActive: true,
        });
        setFeedback({ type: 'ok', text: `Producto "${formState.name}" creado correctamente.` });
      }
      setModalOpen(false);
      await loadDashboardData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudo guardar el producto',
      });
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleQuickSave = async (productId: string): Promise<void> => {
    const draft = quickEdits[productId];
    if (!draft) return;
    setSavingProductId(productId);
    setFeedback(null);
    try {
      const priceCents = Math.round(Number(draft.priceEur) * 100);
      const stock = Number.parseInt(draft.stock, 10);
      await catalogApi.updateProduct(productId, { priceCents, stock });
      setFeedback({ type: 'ok', text: 'Stock y precio actualizados.' });
      await loadDashboardData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Error al actualizar inventario',
      });
    } finally {
      setSavingProductId(null);
    }
  };

  const handleDeactivateProduct = async (product: ProductDTO): Promise<void> => {
    setSavingProductId(product.id);
    setFeedback(null);
    try {
      await catalogApi.deleteProduct(product.id);
      setFeedback({ type: 'ok', text: `Producto "${product.name}" desactivado del catálogo.` });
      await loadDashboardData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudo desactivar el producto',
      });
    } finally {
      setSavingProductId(null);
    }
  };

  const handleOrderStatusChange = async (orderId: string, status: OrderStatus): Promise<void> => {
    setUpdatingOrderId(orderId);
    setFeedback(null);
    try {
      const res = await adminApi.updateOrderStatus(orderId, status);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      const refreshedMetrics = await adminApi.getMetrics();
      setMetrics(refreshedMetrics);
      setFeedback({
        type: 'ok',
        text: `Orden ${orderId.slice(0, 10)} actualizada a estado ${status}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudo cambiar el estado de la orden',
      });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleRetrainMl = async (): Promise<void> => {
    setRetraining(true);
    setFeedback(null);
    try {
      const trainResult = await adminApi.retrainMl();
      setMlTrainMetrics(trainResult);
      setMlStatus({
        service: 'kovexo-ml-service',
        status: 'ok',
        modelVersion: trainResult.modelVersion,
        isTrained: true,
        trainedAt: trainResult.trainedAt,
        numProducts: trainResult.numProducts,
        numInteractions: trainResult.numInteractions,
      });
      setFeedback({
        type: 'ok',
        text: `Modelo ML reentrenado en ${trainResult.trainingDurationMs} ms (${trainResult.numInteractions} interacciones).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiError
            ? err.message
            : 'No se pudo conectar con ml-service para reentrenar',
      });
    } finally {
      setRetraining(false);
    }
  };

  const maxDayRevenue = metrics
    ? Math.max(...metrics.revenueByDay.map((d) => d.revenueCents), 1)
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Panel Administrativo Kovexo</h1>
          <p className="mt-1 text-sm text-slate-400">
            Analítica de ventas, inventario en tiempo real, gestión de pedidos y monitor ML.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboardData()}
          className="inline-flex items-center gap-2 rounded-lg border border-kovexo-border bg-kovexo-surface px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-kovexo-indigo"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Tabs */}
      <div
        className="flex flex-wrap gap-2 border-b border-kovexo-border pb-3"
        role="tablist"
        aria-label="Secciones de administración"
      >
        {(
          [
            { id: 'analytics', label: 'KPIs y Analítica', icon: BarChart3 },
            { id: 'catalog', label: 'Catálogo e Inventario', icon: Box },
            { id: 'orders', label: 'Gestión de Órdenes', icon: PackageCheck },
            { id: 'ml', label: 'Monitor Motor ML', icon: Cpu },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                isActive
                  ? 'bg-kovexo-indigo text-white'
                  : 'border border-kovexo-border bg-kovexo-surface text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar notificación"
            className="text-current opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading && !metrics ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-kovexo-border bg-kovexo-surface/60"
            />
          ))}
        </div>
      ) : null}

      {/* TAB 1: ANALYTICS & KPIs */}
      {activeTab === 'analytics' && metrics && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Ingresos Totales</span>
                <DollarSign className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">
                {formatPriceCents(metrics.totalRevenueCents)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Órdenes pagadas / enviadas</p>
            </div>

            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Órdenes Pagadas</span>
                <ShoppingCart className="h-4 w-4 text-kovexo-cyan" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">{metrics.totalOrders}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                {metrics.totalCustomers} clientes registrados
              </p>
            </div>

            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Ticket Promedio</span>
                <BarChart3 className="h-4 w-4 text-kovexo-indigo" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">
                {formatPriceCents(metrics.averageOrderValueCents)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Conversión estimada: {(metrics.conversionRate * 100).toFixed(1)}%
              </p>
            </div>

            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Alertas Stock Bajo (&lt; 5)</span>
                <AlertTriangle className="h-4 w-4 text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">{metrics.lowStockProducts}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                De {metrics.activeProducts} productos activos
              </p>
            </div>
          </div>

          {/* 14-day Daily Revenue Visual Chart */}
          <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">
                  Ingresos Diarios (Últimos 14 días)
                </h2>
                <p className="text-xs text-slate-400">
                  Distribución diaria de facturación en órdenes confirmadas
                </p>
              </div>
              <span className="text-xs text-slate-500">
                Máximo diario: {formatPriceCents(maxDayRevenue)}
              </span>
            </div>

            <div className="mt-6 flex h-56 items-end gap-1.5 sm:gap-2.5">
              {metrics.revenueByDay.map((point) => {
                const heightPct =
                  point.revenueCents > 0
                    ? Math.max(8, Math.round((point.revenueCents / maxDayRevenue) * 100))
                    : 3;
                return (
                  <div
                    key={point.date}
                    className="group relative flex h-full flex-1 flex-col items-center justify-end"
                  >
                    <div className="pointer-events-none absolute -top-11 z-10 hidden whitespace-nowrap rounded-lg border border-kovexo-border bg-kovexo-obsidian px-2.5 py-1 text-[11px] text-white shadow-lg group-hover:block">
                      <strong>{formatPriceCents(point.revenueCents)}</strong> ({point.ordersCount}{' '}
                      ped.)
                    </div>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-md transition ${
                        point.revenueCents > 0
                          ? 'bg-gradient-to-t from-kovexo-indigo to-kovexo-cyan group-hover:brightness-115'
                          : 'bg-kovexo-border/60'
                      }`}
                    />
                    <span className="mt-2 text-[10px] text-slate-500">
                      {formatShortDate(point.date)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Low Stock & Top Products */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Productos con Stock Bajo (&lt; 5)</h3>
              </div>
              {metrics.lowStockItems.length === 0 ? (
                <p className="mt-4 text-xs text-slate-400">
                  Todo el inventario activo cuenta con al menos 5 unidades disponibles.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-kovexo-border/60">
                  {metrics.lowStockItems.map((item) => (
                    <li
                      key={item.productId}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <span className="font-medium text-slate-200">{item.name}</span>
                      <div className="flex items-center gap-3">
                        <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-300">
                          {item.stock} uds
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('catalog')}
                          className="text-kovexo-cyan hover:underline"
                        >
                          Reponer
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <h3 className="text-sm font-bold text-white">Top Productos por Ingresos</h3>
              <ul className="mt-4 divide-y divide-kovexo-border/60">
                {metrics.topProducts.map((tp) => (
                  <li
                    key={tp.productId}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-slate-200">{tp.name}</p>
                      <p className="text-[11px] text-slate-500">{tp.unitsSold} unidades vendidas</p>
                    </div>
                    <span className="font-bold text-white">
                      {formatPriceCents(tp.revenueCents)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CATALOG & INVENTORY */}
      {activeTab === 'catalog' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white">
              Productos Activos ({products.length})
            </h2>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-kovexo-indigo px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" />
              Nuevo Producto
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-kovexo-border bg-kovexo-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-kovexo-border bg-kovexo-obsidian/70 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Producto</th>
                  <th className="px-4 py-3">Categoría</th>
                  <th className="px-4 py-3">Precio (€)</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kovexo-border/60">
                {products.map((product) => {
                  const draft = quickEdits[product.id] ?? {
                    stock: String(product.stock),
                    priceEur: (product.priceCents / 100).toFixed(2),
                  };
                  const busy = savingProductId === product.id;

                  return (
                    <tr key={product.id} className="hover:bg-kovexo-obsidian/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="h-10 w-10 rounded-lg object-cover"
                          />
                          <div>
                            <p className="font-semibold text-white">{product.name}</p>
                            <p className="text-[11px] text-slate-500">{product.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-300">{product.category?.name ?? '—'}</td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`Precio de ${product.name}`}
                          value={draft.priceEur}
                          onChange={(e) =>
                            setQuickEdits((prev) => ({
                              ...prev,
                              [product.id]: { ...draft, priceEur: e.target.value },
                            }))
                          }
                          className="w-24 rounded-lg border border-kovexo-border bg-kovexo-obsidian px-2 py-1 text-white focus:border-kovexo-indigo focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min="0"
                          aria-label={`Stock de ${product.name}`}
                          value={draft.stock}
                          onChange={(e) =>
                            setQuickEdits((prev) => ({
                              ...prev,
                              [product.id]: { ...draft, stock: e.target.value },
                            }))
                          }
                          className="w-20 rounded-lg border border-kovexo-border bg-kovexo-obsidian px-2 py-1 text-white focus:border-kovexo-indigo focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleQuickSave(product.id)}
                            className="rounded-lg bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50"
                          >
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(product)}
                            title="Editar detalles completos"
                            className="rounded-lg border border-kovexo-border p-1.5 text-slate-300 hover:border-kovexo-indigo hover:text-white"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeactivateProduct(product)}
                            title="Desactivar producto"
                            className="rounded-lg border border-kovexo-border p-1.5 text-slate-400 hover:border-rose-500/60 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ORDERS MANAGEMENT */}
      {activeTab === 'orders' && (
        <div className="overflow-x-auto rounded-2xl border border-kovexo-border bg-kovexo-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-kovexo-border bg-kovexo-obsidian/70 text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Orden</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Artículos</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kovexo-border/60">
              {orders.map((order) => {
                const badge = getOrderStatusBadge(order.status);
                return (
                  <tr key={order.id} className="hover:bg-kovexo-obsidian/40">
                    <td className="px-4 py-3 font-mono text-slate-200">{order.id.slice(0, 12)}</td>
                    <td className="px-4 py-3 text-slate-400">{formatDateTime(order.createdAt)}</td>
                    <td className="px-4 py-3 text-slate-300">
                      {order.items.reduce((acc, item) => acc + item.quantity, 0)} uds (
                      {order.items.length} ref.)
                    </td>
                    <td className="px-4 py-3 font-bold text-white">
                      {formatPriceCents(order.totalCents)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <select
                          aria-label={`Estado orden ${order.id}`}
                          value={order.status}
                          disabled={updatingOrderId === order.id}
                          onChange={(e) =>
                            void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                          }
                          className="rounded-lg border border-kovexo-border bg-kovexo-obsidian px-2 py-1 text-xs text-white focus:border-kovexo-indigo focus:outline-none"
                        >
                          {ORDER_STATUS_OPTIONS.map((statusOption) => (
                            <option key={statusOption} value={statusOption}>
                              {statusOption}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: ML ENGINE MONITOR */}
      {activeTab === 'ml' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-kovexo-indigo/40 bg-gradient-to-br from-kovexo-surface via-kovexo-obsidian to-kovexo-surface p-6">
            <div>
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-kovexo-cyan" />
                <h2 className="text-lg font-bold text-white">
                  Motor Híbrido de Recomendaciones (FastAPI + scikit-learn)
                </h2>
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                Combina filtrado colaborativo item-item (70%) + similitud semántica TF-IDF (30%) y
                ranking diversificado de cold start.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                    mlStatus?.status === 'ok'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  Estado:{' '}
                  {mlStatus?.status === 'ok' ? 'En línea' : (mlStatus?.status ?? 'Sin verificar')}
                </span>
                {(mlTrainMetrics?.modelVersion || mlStatus?.modelVersion) && (
                  <span className="rounded-full border border-kovexo-border bg-kovexo-obsidian px-2.5 py-0.5 text-slate-300">
                    Versión {mlTrainMetrics?.modelVersion ?? mlStatus?.modelVersion}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={retraining}
              onClick={() => void handleRetrainMl()}
              className="inline-flex items-center gap-2 rounded-xl bg-kovexo-indigo px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${retraining ? 'animate-spin' : ''}`} />
              {retraining ? 'Reentrenando modelo...' : 'Reentrenar Modelo ML Ahora'}
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <span className="text-xs text-slate-400">Productos Indexados (`numProducts`)</span>
              <p className="mt-2 text-2xl font-bold text-white">
                {mlTrainMetrics?.numProducts ?? mlStatus?.numProducts ?? '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <span className="text-xs text-slate-400">Interacciones (`numInteractions`)</span>
              <p className="mt-2 text-2xl font-bold text-white">
                {mlTrainMetrics?.numInteractions ?? mlStatus?.numInteractions ?? '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <span className="text-xs text-slate-400">Usuarios en Matriz (`numUsers`)</span>
              <p className="mt-2 text-2xl font-bold text-white">
                {mlTrainMetrics?.numUsers ?? '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <span className="text-xs text-slate-400">
                Dispersión de Matriz (`matrixSparsity`)
              </span>
              <p className="mt-2 text-2xl font-bold text-kovexo-cyan">
                {mlTrainMetrics ? `${(mlTrainMetrics.matrixSparsity * 100).toFixed(2)}%` : '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <span className="text-xs text-slate-400">Duración Entrenamiento</span>
              <p className="mt-2 text-2xl font-bold text-white">
                {mlTrainMetrics ? `${mlTrainMetrics.trainingDurationMs} ms` : '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-5">
              <span className="text-xs text-slate-400">Último Entrenamiento (`trainedAt`)</span>
              <p className="mt-2 text-sm font-semibold text-white">
                {mlTrainMetrics?.trainedAt
                  ? formatDateTime(mlTrainMetrics.trainedAt)
                  : mlStatus?.trainedAt
                    ? formatDateTime(mlStatus.trainedAt)
                    : 'Pendiente de entrenamiento'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={formState.id ? 'Editar producto' : 'Crear nuevo producto'}
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-kovexo-border bg-kovexo-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-kovexo-border pb-3">
              <h3 className="text-base font-bold text-white">
                {formState.id ? 'Editar Producto' : 'Crear Nuevo Producto'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar modal"
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveModal(e)} className="mt-4 space-y-3.5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-slate-300">Nombre</label>
                  <input
                    required
                    value={formState.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setFormState((prev) => ({
                        ...prev,
                        name: nextName,
                        slug: prev.id ? prev.slug : slugify(nextName),
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-2 text-white focus:border-kovexo-indigo focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300">Slug</label>
                  <input
                    required
                    value={formState.slug}
                    onChange={(e) => setFormState((prev) => ({ ...prev, slug: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-2 text-white focus:border-kovexo-indigo focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300">Descripción</label>
                <textarea
                  required
                  rows={3}
                  minLength={10}
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-2 text-white focus:border-kovexo-indigo focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-slate-300">Precio (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={formState.priceEur}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, priceEur: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-2 text-white focus:border-kovexo-indigo focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300">Stock</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formState.stock}
                    onChange={(e) => setFormState((prev) => ({ ...prev, stock: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-2 text-white focus:border-kovexo-indigo focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-300">Categoría</label>
                  <select
                    required
                    value={formState.categoryId}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, categoryId: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-2 text-white focus:border-kovexo-indigo focus:outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300">URL de imagen</label>
                <input
                  type="url"
                  required
                  value={formState.imageUrl}
                  onChange={(e) => setFormState((prev) => ({ ...prev, imageUrl: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-2 text-white focus:border-kovexo-indigo focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-300">Etiquetas (separadas por coma)</label>
                <input
                  value={formState.tags}
                  onChange={(e) => setFormState((prev) => ({ ...prev, tags: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-2 text-white focus:border-kovexo-indigo focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-kovexo-border px-4 py-2 text-slate-300 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingForm}
                  className="rounded-lg bg-kovexo-indigo px-5 py-2 font-semibold text-white hover:brightness-110 disabled:opacity-60"
                >
                  {submittingForm
                    ? 'Guardando...'
                    : formState.id
                      ? 'Guardar Cambios'
                      : 'Crear Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
