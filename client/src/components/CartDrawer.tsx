import { useEffect, useState, type JSX } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { ApiError, checkoutApi } from '../lib/api';
import { formatPriceCents } from '../utils/format';

export function CartDrawer(): JSX.Element | null {
  const { user } = useAuth();
  const {
    cart,
    isOpen,
    isUpdating,
    error,
    closeCart,
    clearError,
    updateQuantity,
    removeItem,
    clearCart,
    refreshCart,
  } = useCart();
  const navigate = useNavigate();

  const [checkingOut, setCheckingOut] = useState(false);
  const [confirmingDemo, setConfirmingDemo] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [pendingDemoOrderId, setPendingDemoOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setPendingDemoOrderId(null);
      setCheckoutError(null);
      setConfirmingClear(false);
      return;
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        closeCart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeCart]);

  if (!isOpen) {
    return null;
  }

  const handleCheckout = async (): Promise<void> => {
    setCheckoutError(null);
    clearError();

    if (!user) {
      closeCart();
      navigate('/login?redirect=/');
      return;
    }

    setCheckingOut(true);
    try {
      const session = await checkoutApi.createSession();
      if (session.mode === 'paypal') {
        window.location.assign(session.checkoutUrl);
        return;
      }
      setPendingDemoOrderId(session.orderId);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'No se pudo iniciar la sesión de checkout';
      setCheckoutError(msg);
    } finally {
      setCheckingOut(false);
    }
  };

  const handleQuickDemoCheckout = async (): Promise<void> => {
    setCheckoutError(null);
    clearError();

    if (!user) {
      closeCart();
      navigate('/login?redirect=/');
      return;
    }

    setConfirmingDemo(true);
    try {
      const session = await checkoutApi.createSession();
      const confirmed = await checkoutApi.demoConfirm(session.orderId);
      await refreshCart();
      closeCart();
      navigate(`/checkout/success?orderId=${encodeURIComponent(confirmed.order.id)}&mode=demo`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'No se pudo completar el pago demo';
      setCheckoutError(msg);
    } finally {
      setConfirmingDemo(false);
    }
  };

  const handleConfirmPendingDemo = async (): Promise<void> => {
    if (!pendingDemoOrderId) return;
    setConfirmingDemo(true);
    setCheckoutError(null);
    try {
      const confirmed = await checkoutApi.demoConfirm(pendingDemoOrderId);
      await refreshCart();
      closeCart();
      navigate(`/checkout/success?orderId=${encodeURIComponent(confirmed.order.id)}&mode=demo`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'No se pudo confirmar el pago demo';
      setCheckoutError(msg);
    } finally {
      setConfirmingDemo(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Carrito de compras"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
        onClick={closeCart}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-kovexo-border bg-kovexo-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-kovexo-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-kovexo-cyan" aria-hidden="true" />
            <h2 className="text-base font-semibold text-white tabular-nums">
              Tu Carrito ({cart.totalItems})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Cerrar carrito"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-kovexo-obsidian hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {(error || checkoutError) && (
          <div
            role="alert"
            aria-live="polite"
            className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{checkoutError ?? error}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBag className="h-12 w-12 text-slate-700" aria-hidden="true" />
              <p className="mt-4 text-sm font-medium text-slate-300">Tu carrito está vacío</p>
              <p className="mt-1 text-xs text-slate-400">
                Explora el catálogo y añade tus favoritos de tecnología y setup.
              </p>
              <button
                type="button"
                onClick={closeCart}
                className="mt-5 rounded-lg bg-kovexo-indigo px-4 py-2 text-xs font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
              >
                Explorar catálogo
              </button>
            </div>
          ) : (
            <ul className="space-y-3">
              {cart.items.map((item) => {
                const title = item.name ?? item.product?.name ?? item.productId;
                const slug = item.slug ?? item.product?.slug;
                const imageUrl = item.imageUrl ?? item.product?.imageUrl;
                const maxStock = item.stock ?? item.product?.stock ?? 99;
                const lineTotal = item.lineTotalCents ?? item.unitPriceCents * item.quantity;

                return (
                  <li
                    key={item.productId}
                    className="flex gap-3.5 rounded-xl border border-kovexo-border bg-kovexo-obsidian/70 p-3"
                  >
                    {imageUrl && (
                      <img
                        src={imageUrl}
                        alt={title}
                        width={72}
                        height={72}
                        loading="lazy"
                        className="h-18 w-18 shrink-0 rounded-lg object-cover"
                      />
                    )}
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        {slug ? (
                          <Link
                            to={`/products/${slug}`}
                            onClick={closeCart}
                            className="line-clamp-1 rounded-sm text-sm font-semibold text-white transition-colors hover:text-kovexo-cyan focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
                          >
                            {title}
                          </Link>
                        ) : (
                          <span className="line-clamp-1 text-sm font-semibold text-white">
                            {title}
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => void removeItem(item.productId)}
                          aria-label={`Eliminar ${title}`}
                          className="rounded p-0.5 text-slate-400 transition-colors hover:text-rose-400 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <span className="text-xs text-slate-400 tabular-nums">
                        {formatPriceCents(item.unitPriceCents)} / ud
                      </span>

                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-lg border border-kovexo-border bg-kovexo-surface">
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => void updateQuantity(item.productId, item.quantity - 1)}
                            aria-label="Disminuir cantidad"
                            className="rounded-l-lg p-1.5 text-slate-300 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="min-w-[28px] text-center text-xs font-semibold text-white tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={isUpdating || item.quantity >= maxStock}
                            onClick={() => void updateQuantity(item.productId, item.quantity + 1)}
                            aria-label="Aumentar cantidad"
                            className="rounded-r-lg p-1.5 text-slate-300 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <span className="text-sm font-bold text-white tabular-nums">
                          {formatPriceCents(lineTotal)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="border-t border-kovexo-border bg-kovexo-obsidian/80 p-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-400">Subtotal</span>
              <span className="text-lg font-bold text-white tabular-nums">
                {formatPriceCents(cart.subtotalCents)}
              </span>
            </div>

            {pendingDemoOrderId ? (
              <div className="mt-4 space-y-3 rounded-xl border border-kovexo-cyan/40 bg-kovexo-cyan/10 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-kovexo-cyan">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Checkout Demo Integrado (PayPal Sandbox Fallback)
                </div>
                <p className="text-xs text-slate-300">
                  Orden{' '}
                  <code translate="no" className="text-white">
                    {pendingDemoOrderId.slice(0, 12)}…
                  </code>{' '}
                  creada en estado <strong>PENDING</strong>. Confirma para ejecutar el flujo
                  idempotente de pago, descuento de stock y telemetría ML.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={confirmingDemo}
                    onClick={() => void handleConfirmPendingDemo()}
                    className="flex-1 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:opacity-60"
                  >
                    {confirmingDemo ? 'Confirmando pago…' : 'Confirmar Pago Demo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDemoOrderId(null)}
                    className="rounded-lg border border-kovexo-border px-3 py-2 text-xs text-slate-300 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  disabled={checkingOut || confirmingDemo || isUpdating}
                  onClick={() => void handleCheckout()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-kovexo-indigo px-4 py-3 text-sm font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:opacity-60"
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  {checkingOut
                    ? 'Conectando pasarela…'
                    : user
                      ? 'Finalizar Compra'
                      : 'Inicia sesión para comprar'}
                </button>

                {user && (
                  <button
                    type="button"
                    disabled={checkingOut || confirmingDemo || isUpdating}
                    onClick={() => void handleQuickDemoCheckout()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-kovexo-border bg-kovexo-surface px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-kovexo-cyan/50 hover:text-kovexo-cyan focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {confirmingDemo ? 'Confirmando demo…' : 'Simular Pago Demo'}
                  </button>
                )}

                {confirmingClear ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs">
                    <span className="text-rose-200">¿Vaciar todo el carrito?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => {
                          setConfirmingClear(false);
                          void clearCart();
                        }}
                        className="rounded bg-rose-500 px-2.5 py-1 font-semibold text-white transition-colors hover:bg-rose-400 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingClear(false)}
                        className="rounded border border-kovexo-border px-2 py-1 text-slate-300 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => setConfirmingClear(true)}
                    className="w-full rounded-lg py-1.5 text-xs text-slate-400 transition-colors hover:text-rose-300 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
                  >
                    Vaciar carrito
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
