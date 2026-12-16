import { useEffect, useState, type JSX } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { OrderDTO } from '@kovexo/shared';
import { AlertCircle, CheckCircle2, Loader2, Package, ShoppingBag } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { ApiError, checkoutApi } from '../lib/api';
import { formatPriceCents, getOrderStatusBadge } from '../utils/format';

export function CheckoutSuccessPage(): JSX.Element {
  const [searchParams] = useSearchParams();
  const { user, isLoading: authLoading } = useAuth();
  const { refreshCart } = useCart();

  const orderIdParam = searchParams.get('orderId');
  const paypalToken = searchParams.get('token');

  const [capturing, setCapturing] = useState<boolean>(Boolean(paypalToken));
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderDTO | null>(null);

  useEffect(() => {
    if (!paypalToken) {
      void refreshCart();
      setCapturing(false);
      return;
    }

    if (authLoading) {
      return;
    }

    if (!user) {
      setCapturing(false);
      setCaptureError('Inicia sesión para completar la captura de tu orden de PayPal.');
      return;
    }

    let cancelled = false;
    setCapturing(true);
    setCaptureError(null);

    checkoutApi
      .capturePayPal(paypalToken)
      .then((res) => {
        if (!cancelled) {
          setConfirmedOrder(res.order);
        }
        return refreshCart();
      })
      .catch((err) => {
        if (!cancelled) {
          setCaptureError(
            err instanceof ApiError
              ? err.message
              : 'No se pudo capturar el pago en PayPal. Inténtalo nuevamente.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCapturing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [paypalToken, user, authLoading, refreshCart]);

  if (capturing) {
    return (
      <div className="mx-auto max-w-lg py-12">
        <div
          aria-live="polite"
          className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-8 text-center"
        >
          <Loader2
            className="mx-auto h-10 w-10 text-kovexo-cyan motion-safe:animate-spin"
            aria-hidden="true"
          />
          <h1 className="mt-4 text-xl font-bold text-balance text-white">
            Capturando pago con PayPal…
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Estamos validando la aprobación y actualizando el inventario de tu pedido.
          </p>
        </div>
      </div>
    );
  }

  if (captureError) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <div
          role="alert"
          aria-live="polite"
          className="rounded-2xl border border-rose-500/40 bg-kovexo-surface p-8 text-center"
        >
          <AlertCircle className="mx-auto h-12 w-12 text-rose-400" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-balance text-white">
            No se pudo completar la captura
          </h1>
          <p className="mt-2 text-sm text-rose-200">{captureError}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/orders"
              className="rounded-xl bg-kovexo-indigo px-5 py-2.5 text-sm font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
            >
              Revisar Mis Pedidos
            </Link>
            <Link
              to="/"
              className="rounded-xl border border-kovexo-border px-5 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-500 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
            >
              Volver al catálogo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const displayOrderId = confirmedOrder?.id ?? orderIdParam;
  const statusBadge = confirmedOrder ? getOrderStatusBadge(confirmedOrder.status) : null;

  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="rounded-2xl border border-emerald-500/30 bg-kovexo-surface p-8 text-center shadow-xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-2xl font-bold text-balance text-white">
          ¡Pedido confirmado con éxito!
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Hemos registrado tu pago, actualizado el inventario y alimentado nuestro motor de
          recomendaciones ML con tu compra.
        </p>

        {(displayOrderId || paypalToken || confirmedOrder) && (
          <div className="mt-5 space-y-2 rounded-xl border border-kovexo-border bg-kovexo-obsidian p-4 text-left text-xs text-slate-400">
            {displayOrderId && (
              <div className="flex items-center justify-between gap-2">
                <span>Referencia de orden</span>
                <code translate="no" className="font-mono text-kovexo-cyan">
                  {displayOrderId}
                </code>
              </div>
            )}
            {confirmedOrder?.paymentCaptureId && (
              <div className="flex items-center justify-between gap-2">
                <span>ID de captura</span>
                <code translate="no" className="font-mono text-slate-200">
                  {confirmedOrder.paymentCaptureId}
                </code>
              </div>
            )}
            {paypalToken && !confirmedOrder?.paymentCaptureId && (
              <div className="flex items-center justify-between gap-2">
                <span>Token PayPal</span>
                <code translate="no" className="font-mono text-slate-200">
                  {paypalToken}
                </code>
              </div>
            )}
            {confirmedOrder && statusBadge && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span>Estado</span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadge.className}`}
                >
                  {statusBadge.label}
                </span>
              </div>
            )}
            {confirmedOrder && (
              <div className="flex items-center justify-between gap-2 border-t border-kovexo-border/70 pt-2 text-sm font-bold text-white">
                <span>Total pagado</span>
                <span className="tabular-nums">{formatPriceCents(confirmedOrder.totalCents)}</span>
              </div>
            )}
          </div>
        )}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            to="/orders"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-kovexo-indigo px-5 py-2.5 text-sm font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            Ver Mis Pedidos
          </Link>
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-kovexo-border bg-kovexo-obsidian px-5 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-500 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            Seguir comprando
          </Link>
        </div>
      </div>
    </div>
  );
}
