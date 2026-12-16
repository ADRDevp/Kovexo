import { useEffect, useState, type JSX } from 'react';
import { Link, Navigate } from 'react-router-dom';
import type { OrderDTO } from '@kovexo/shared';
import { Package, ShoppingBag } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ordersApi } from '../lib/api';
import { formatDateTime, formatPriceCents, getOrderStatusBadge } from '../utils/format';

export function OrdersPage(): JSX.Element {
  const { user, isLoading: authLoading } = useAuth();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    setLoading(true);
    ordersApi
      .listMyOrders()
      .then((res) => {
        if (active) setOrders(res.items);
      })
      .catch(() => {
        if (active) setError('No se pudo cargar tu historial de pedidos.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, authLoading]);

  if (!authLoading && !user) {
    return <Navigate to="/login?redirect=/orders" replace />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-balance text-white">Mis Pedidos</h1>
          <p className="mt-1 text-sm text-slate-400">
            Historial completo de compras y estado de envío en Kovexo.
          </p>
        </div>
        <Link
          to="/"
          className="rounded-lg border border-kovexo-border bg-kovexo-surface px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-kovexo-indigo focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
        >
          Ir al catálogo
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {loading || authLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-36 rounded-2xl border border-kovexo-border bg-kovexo-surface/60 motion-safe:animate-pulse"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-10 text-center">
          <Package className="mx-auto h-10 w-10 text-slate-600" aria-hidden="true" />
          <p className="mt-3 text-base font-medium text-slate-200">Todavía no tienes pedidos</p>
          <p className="mt-1 text-xs text-slate-400">
            Cuando finalices una compra aparecerá aquí con su seguimiento.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-kovexo-indigo px-4 py-2 text-xs font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            Explorar productos
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const badge = getOrderStatusBadge(order.status);
            return (
              <article
                key={order.id}
                className="overflow-hidden rounded-2xl border border-kovexo-border bg-kovexo-surface"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-kovexo-border/80 bg-kovexo-obsidian/60 px-5 py-3.5 text-xs">
                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <span className="text-slate-400">Orden </span>
                      <code translate="no" className="font-mono text-slate-200">
                        {order.id.slice(0, 12)}
                      </code>
                    </div>
                    <span className="text-slate-400">{formatDateTime(order.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-sm font-bold text-white tabular-nums">
                      {formatPriceCents(order.totalCents)}
                    </span>
                  </div>
                </div>

                <ul className="divide-y divide-kovexo-border/60 px-5">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-4 py-3.5">
                      <div className="flex min-w-0 items-center gap-3.5">
                        {item.product?.imageUrl && (
                          <img
                            src={item.product.imageUrl}
                            alt={item.product.name}
                            width={48}
                            height={48}
                            loading="lazy"
                            className="h-12 w-12 shrink-0 rounded-lg object-cover"
                          />
                        )}
                        <div className="min-w-0">
                          {item.product?.slug ? (
                            <Link
                              to={`/products/${item.product.slug}`}
                              className="block truncate rounded-sm text-sm font-semibold text-white transition-colors hover:text-kovexo-cyan focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
                            >
                              {item.product.name}
                            </Link>
                          ) : (
                            <span className="block truncate text-sm font-semibold text-white">
                              {item.productId}
                            </span>
                          )}
                          <p className="text-xs text-slate-400 tabular-nums">
                            {item.quantity} × {formatPriceCents(item.unitPriceCents)}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-slate-200 tabular-nums">
                        {formatPriceCents(item.quantity * item.unitPriceCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
