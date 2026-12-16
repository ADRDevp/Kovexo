import { useEffect, useState, type JSX } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ProductDTO, RecommendationResponseDTO } from '@kovexo/shared';
import { ArrowLeft, CheckCircle2, Minus, Plus, ShoppingBag, Sparkles, Tag } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useCart } from '../context/CartContext';
import { catalogApi, eventsApi, recommendationsApi } from '../lib/api';
import { formatPriceCents, getStrategyBadge } from '../utils/format';

export function ProductDetailPage(): JSX.Element {
  const { slug } = useParams<{ slug: string }>();
  const { addItem } = useCart();

  const [product, setProduct] = useState<ProductDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);

  const [similar, setSimilar] = useState<RecommendationResponseDTO | null>(null);
  const [loadingSimilar, setLoadingSimilar] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setError(null);
    setQuantity(1);

    catalogApi
      .getProductBySlug(slug)
      .then((res) => {
        if (!active) return;
        setProduct(res.product);
        // Silent VIEW telemetry event
        eventsApi.trackEvent(res.product.id, 'VIEW');

        setLoadingSimilar(true);
        recommendationsApi
          .getSimilar(res.product.id, 4)
          .then((simRes) => {
            if (active) setSimilar(simRes);
          })
          .catch(() => {
            if (active) setSimilar(null);
          })
          .finally(() => {
            if (active) setLoadingSimilar(false);
          });
      })
      .catch(() => {
        if (active) {
          setProduct(null);
          setError('Producto no encontrado o inactivo.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const handleAddToCart = async (): Promise<void> => {
    if (!product || product.stock <= 0 || adding) return;
    setAdding(true);
    try {
      await addItem(product.id, quantity, true);
    } catch {
      // Handled in CartContext
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return (
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="aspect-[4/3] rounded-2xl bg-kovexo-surface motion-safe:animate-pulse" />
        <div className="space-y-4">
          <div className="h-6 w-32 rounded bg-kovexo-surface motion-safe:animate-pulse" />
          <div className="h-10 w-3/4 rounded bg-kovexo-surface motion-safe:animate-pulse" />
          <div className="h-24 rounded bg-kovexo-surface motion-safe:animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div
        role="alert"
        aria-live="polite"
        className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-10 text-center"
      >
        <p className="text-base font-medium text-rose-300">{error ?? 'Producto no disponible'}</p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-kovexo-indigo px-4 py-2 text-sm font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver al catálogo
        </Link>
      </div>
    );
  }

  const outOfStock = product.stock <= 0;
  const strategyBadge = similar ? getStrategyBadge(similar.strategy) : null;

  return (
    <div className="space-y-12">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-sm text-slate-400 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver al catálogo
        </Link>
      </div>

      <section className="grid gap-8 lg:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-kovexo-border bg-kovexo-surface">
          <img
            src={product.imageUrl}
            alt={product.name}
            width={800}
            height={600}
            fetchPriority="high"
            className="h-full max-h-[480px] w-full object-cover"
          />
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-kovexo-border bg-kovexo-surface p-6 sm:p-8">
          <div>
            <span className="inline-block rounded-full border border-kovexo-cyan/30 bg-kovexo-cyan/10 px-3 py-1 text-xs font-semibold text-kovexo-cyan">
              {product.category?.name ?? 'Kovexo'}
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-balance text-white sm:text-3xl">
              {product.name}
            </h1>

            <div className="mt-4 flex items-baseline gap-4">
              <span className="text-3xl font-bold text-white tabular-nums">
                {formatPriceCents(product.priceCents)}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${
                  outOfStock
                    ? 'text-rose-400'
                    : product.stock < 5
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {outOfStock ? 'Sin stock disponible' : `${product.stock} unidades en inventario`}
              </span>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-slate-300">{product.description}</p>

            {product.tags.length > 0 && (
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <Tag className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {product.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-kovexo-border bg-kovexo-obsidian px-2.5 py-1 text-xs text-slate-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="mt-8 border-t border-kovexo-border pt-6">
            <div className="flex flex-wrap items-center gap-4">
              <div className="inline-flex items-center rounded-xl border border-kovexo-border bg-kovexo-obsidian">
                <button
                  type="button"
                  disabled={outOfStock || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Reducir cantidad"
                  className="rounded-l-xl p-3 text-slate-300 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="min-w-[40px] text-center text-sm font-bold text-white tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={outOfStock || quantity >= product.stock}
                  onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                  aria-label="Aumentar cantidad"
                  className="rounded-r-xl p-3 text-slate-300 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock || adding}
                onClick={() => void handleAddToCart()}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-kovexo-indigo px-6 py-3.5 text-sm font-semibold text-white tabular-nums transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                {outOfStock
                  ? 'Agotado'
                  : adding
                    ? 'Añadiendo…'
                    : `Añadir al carrito · ${formatPriceCents(product.priceCents * quantity)}`}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Similar Products ML Section */}
      <section aria-labelledby="similar-ml-heading" className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <Sparkles className="h-5 w-5 text-kovexo-cyan" aria-hidden="true" />
          <h2 id="similar-ml-heading" className="text-xl font-bold text-balance text-white">
            Productos similares (Motor ML)
          </h2>
          {strategyBadge && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${strategyBadge.className}`}
            >
              {strategyBadge.label}
            </span>
          )}
        </div>

        {loadingSimilar ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-72 rounded-xl border border-kovexo-border bg-kovexo-surface/60 motion-safe:animate-pulse"
              />
            ))}
          </div>
        ) : similar && similar.recommendations.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {similar.recommendations.map((rec) =>
              rec.product ? (
                <ProductCard
                  key={rec.productId}
                  product={rec.product}
                  mlReason={rec.reason}
                  mlScore={rec.score}
                />
              ) : null,
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-400">No hay productos similares disponibles.</p>
        )}
      </section>
    </div>
  );
}
