import { useEffect, useState, type JSX } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  CategoryDTO,
  ProductDTO,
  ProductSort,
  RecommendationResponseDTO,
} from '@kovexo/shared';
import { ChevronLeft, ChevronRight, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useAuth } from '../context/AuthContext';
import { catalogApi, recommendationsApi } from '../lib/api';
import { getStrategyBadge } from '../utils/format';

export function CatalogPage(): JSX.Element {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const search = searchParams.get('search') ?? '';
  const selectedCategory = searchParams.get('category') ?? '';
  const sort = (searchParams.get('sort') as ProductSort | null) ?? 'newest';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const minPriceEur = searchParams.get('minEur') ?? '';
  const maxPriceEur = searchParams.get('maxEur') ?? '';

  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);

  const [recommendations, setRecommendations] = useState<RecommendationResponseDTO | null>(null);
  const [loadingRecs, setLoadingRecs] = useState(true);

  useEffect(() => {
    let active = true;
    catalogApi
      .listCategories()
      .then((res) => {
        if (active) setCategories(res.items);
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingRecs(true);
    recommendationsApi
      .getForYou(6)
      .then((res) => {
        if (active) setRecommendations(res);
      })
      .catch(() => {
        if (active) setRecommendations(null);
      })
      .finally(() => {
        if (active) setLoadingRecs(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    setLoadingProducts(true);
    setProductsError(null);

    const parsedMin = minPriceEur.trim() !== '' ? Number(minPriceEur) : undefined;
    const parsedMax = maxPriceEur.trim() !== '' ? Number(maxPriceEur) : undefined;

    catalogApi
      .listProducts({
        search: search || undefined,
        category: selectedCategory || undefined,
        minPrice:
          parsedMin !== undefined && Number.isFinite(parsedMin) && parsedMin >= 0
            ? Math.round(parsedMin * 100)
            : undefined,
        maxPrice:
          parsedMax !== undefined && Number.isFinite(parsedMax) && parsedMax >= 0
            ? Math.round(parsedMax * 100)
            : undefined,
        sort,
        page,
        limit: 12,
      })
      .then((res) => {
        if (active) {
          setProducts(res.items);
          setPagination(res.pagination);
        }
      })
      .catch(() => {
        if (active) {
          setProductsError('No se pudo cargar el catálogo. Verifica que el servidor esté activo.');
        }
      })
      .finally(() => {
        if (active) setLoadingProducts(false);
      });

    return () => {
      active = false;
    };
  }, [search, selectedCategory, minPriceEur, maxPriceEur, sort, page]);

  const updateParam = (key: string, value: string): void => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (key !== 'page') {
      next.delete('page');
    }
    setSearchParams(next, { replace: true });
  };

  const resetFilters = (): void => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const hasActiveFilters = Boolean(
    search || selectedCategory || minPriceEur || maxPriceEur || sort !== 'newest',
  );

  const strategyBadge = recommendations ? getStrategyBadge(recommendations.strategy) : null;

  return (
    <div className="space-y-10">
      {/* Compact Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-kovexo-border bg-gradient-to-br from-kovexo-surface via-kovexo-obsidian to-kovexo-surface px-6 py-8 sm:px-10 sm:py-10">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-kovexo-indigo/15 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-kovexo-indigo/40 bg-kovexo-indigo/10 px-3 py-1 text-xs font-medium text-kovexo-cyan">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Kovexo Storefront · Recomendaciones Híbridas en Tiempo Real
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-balance text-white sm:text-4xl">
              Audio, Setup y Movilidad curados para tu flujo diario.
            </h1>
            <p className="mt-2.5 text-sm text-slate-400 sm:text-base">
              {user
                ? `Hola ${user.name.split(' ')[0]}, nuestro motor ML adapta estas sugerencias según tu perfil e historial.`
                : 'Explora nuestro catálogo tecnológico o inicia sesión con una cuenta demo para ver el filtrado colaborativo en acción.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-slate-300">
            <div className="rounded-xl border border-kovexo-border bg-kovexo-obsidian/70 px-4 py-2.5">
              <span className="block text-slate-400">Catálogo activo</span>
              <span className="font-semibold text-white tabular-nums">
                {pagination.total} productos
              </span>
            </div>
            <div className="rounded-xl border border-kovexo-border bg-kovexo-obsidian/70 px-4 py-2.5">
              <span className="block text-slate-400">Envío Express</span>
              <span className="font-semibold text-kovexo-cyan tabular-nums">24/48h asegurado</span>
            </div>
          </div>
        </div>
      </section>

      {/* ML Recommendations: Recomendado para ti */}
      <section aria-labelledby="ml-for-you-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-kovexo-cyan" aria-hidden="true" />
            <h2 id="ml-for-you-heading" className="text-xl font-bold text-balance text-white">
              Recomendado para ti
            </h2>
            {strategyBadge && (
              <span
                data-testid="ml-strategy-badge"
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${strategyBadge.className}`}
              >
                {strategyBadge.label}
              </span>
            )}
          </div>
          {recommendations && (
            <span className="text-xs text-slate-400 tabular-nums">
              Motor v{recommendations.modelVersion}
            </span>
          )}
        </div>

        {loadingRecs ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-72 rounded-xl border border-kovexo-border bg-kovexo-surface/60 motion-safe:animate-pulse"
              />
            ))}
          </div>
        ) : recommendations && recommendations.recommendations.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {recommendations.recommendations.map((rec) =>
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
          <div className="rounded-xl border border-kovexo-border bg-kovexo-surface/50 p-5 text-sm text-slate-400">
            Aún no hay recomendaciones disponibles para mostrar.
          </div>
        )}
      </section>

      {/* Filter Bar & Full Catalog */}
      <section id="catalogo" aria-labelledby="catalog-heading" className="scroll-mt-24 space-y-6">
        <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-kovexo-cyan" aria-hidden="true" />
              <h2 id="catalog-heading" className="text-lg font-bold text-balance text-white">
                Explorar Catálogo
              </h2>
              {search && (
                <span className="rounded-md bg-kovexo-indigo/15 px-2 py-0.5 text-xs text-indigo-300">
                  Búsqueda: “{search}”
                </span>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-slate-400 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Limpiar filtros
              </button>
            )}
          </div>

          {/* Category pills */}
          <div
            className="mt-4 flex flex-wrap gap-2"
            role="group"
            aria-label="Filtrar por categoría"
          >
            <button
              type="button"
              aria-pressed={selectedCategory === ''}
              onClick={() => updateParam('category', '')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none ${
                selectedCategory === ''
                  ? 'bg-kovexo-indigo text-white'
                  : 'border border-kovexo-border bg-kovexo-obsidian text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              Todas
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={selectedCategory === cat.slug}
                onClick={() => updateParam('category', cat.slug)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none ${
                  selectedCategory === cat.slug
                    ? 'bg-kovexo-indigo text-white'
                    : 'border border-kovexo-border bg-kovexo-obsidian text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Price range & sort */}
          <div className="mt-4 grid gap-3 border-t border-kovexo-border/70 pt-4 sm:grid-cols-3">
            <div>
              <label htmlFor="filter-min-price" className="block text-xs text-slate-400">
                Precio mínimo (€)
              </label>
              <input
                id="filter-min-price"
                name="minPrice"
                type="number"
                inputMode="decimal"
                autoComplete="off"
                min={0}
                placeholder="0…"
                value={minPriceEur}
                onChange={(e) => updateParam('minEur', e.target.value)}
                className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-1.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-kovexo-indigo focus-visible:ring-2 focus-visible:ring-kovexo-indigo focus-visible:outline-none"
              />
            </div>

            <div>
              <label htmlFor="filter-max-price" className="block text-xs text-slate-400">
                Precio máximo (€)
              </label>
              <input
                id="filter-max-price"
                name="maxPrice"
                type="number"
                inputMode="decimal"
                autoComplete="off"
                min={0}
                placeholder="1000…"
                value={maxPriceEur}
                onChange={(e) => updateParam('maxEur', e.target.value)}
                className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-1.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-kovexo-indigo focus-visible:ring-2 focus-visible:ring-kovexo-indigo focus-visible:outline-none"
              />
            </div>

            <div>
              <label htmlFor="filter-sort" className="block text-xs text-slate-400">
                Ordenar por
              </label>
              <select
                id="filter-sort"
                name="sort"
                value={sort}
                onChange={(e) => updateParam('sort', e.target.value)}
                className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-1.5 text-sm text-white transition-colors focus:border-kovexo-indigo focus-visible:ring-2 focus-visible:ring-kovexo-indigo focus-visible:outline-none"
              >
                <option value="newest">Más recientes</option>
                <option value="price_asc">Precio: menor a mayor</option>
                <option value="price_desc">Precio: mayor a menor</option>
              </select>
            </div>
          </div>
        </div>

        {/* Product Grid */}
        {productsError ? (
          <div
            role="alert"
            aria-live="polite"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-center text-sm text-rose-200"
          >
            {productsError}
          </div>
        ) : loadingProducts ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-80 rounded-xl border border-kovexo-border bg-kovexo-surface/60 motion-safe:animate-pulse"
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-xl border border-kovexo-border bg-kovexo-surface/50 p-10 text-center">
            <p className="text-base font-medium text-slate-200">
              No encontramos productos con esos filtros.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-lg bg-kovexo-indigo px-4 py-2 text-xs font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
            >
              Ver todo el catálogo
            </button>
          </div>
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-4">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => updateParam('page', String(pagination.page - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-kovexo-border bg-kovexo-surface px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-kovexo-indigo focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Anterior
                </button>
                <span className="text-xs text-slate-400 tabular-nums">
                  Página <strong className="text-white">{pagination.page}</strong> de{' '}
                  <strong className="text-white">{pagination.totalPages}</strong>
                </span>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => updateParam('page', String(pagination.page + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-kovexo-border bg-kovexo-surface px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-kovexo-indigo focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Siguiente
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
