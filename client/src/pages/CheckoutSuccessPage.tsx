import { useEffect, useState, type JSX } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Package, ShoppingBag } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { checkoutApi } from '../lib/api';

export function CheckoutSuccessPage(): JSX.Element {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { refreshCart } = useCart();

  const orderId = searchParams.get('orderId');
  const sessionId = searchParams.get('session_id');
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(orderId);

  useEffect(() => {
    void refreshCart();

    if (user && !orderId && sessionId && sessionId.startsWith('cs_sim_')) {
      void checkoutApi
        .simulateSuccess({ sessionId })
        .then((res) => {
          setConfirmedOrderId(res.order.id);
          return refreshCart();
        })
        .catch(() => {
          // Order may already be confirmed
        });
    }
  }, [user, orderId, sessionId, refreshCart]);

  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="rounded-2xl border border-emerald-500/30 bg-kovexo-surface p-8 text-center shadow-xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h1 className="mt-5 text-2xl font-bold text-white">¡Pedido confirmado con éxito!</h1>
        <p className="mt-2 text-sm text-slate-400">
          Hemos registrado tu pago, actualizado el inventario y alimentado nuestro motor de
          recomendaciones ML con tu compra.
        </p>

        {(confirmedOrderId || sessionId) && (
          <div className="mt-5 rounded-xl border border-kovexo-border bg-kovexo-obsidian p-3 text-xs text-slate-400">
            {confirmedOrderId && (
              <p>
                Referencia de orden:{' '}
                <code className="font-mono text-kovexo-cyan">{confirmedOrderId}</code>
              </p>
            )}
            {sessionId && (
              <p className="mt-1 truncate">
                Sesión: <code className="font-mono text-slate-300">{sessionId}</code>
              </p>
            )}
          </div>
        )}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            to="/orders"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-kovexo-indigo px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
          >
            <Package className="h-4 w-4" />
            Ver Mis Pedidos
          </Link>
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-kovexo-border bg-kovexo-obsidian px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500"
          >
            <ShoppingBag className="h-4 w-4" />
            Seguir comprando
          </Link>
        </div>
      </div>
    </div>
  );
}
