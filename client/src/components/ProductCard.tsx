import { useState, type JSX } from 'react';
import { Link } from 'react-router-dom';
import type { ProductDTO } from '@kovexo/shared';
import { Check, Plus, Sparkles } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatPriceCents } from '../utils/format';

interface ProductCardProps {
  product: ProductDTO;
  mlReason?: string;
  mlScore?: number;
}

export function ProductCard({ product, mlReason, mlScore }: ProductCardProps): JSX.Element {
  const { addItem } = useCart();
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const outOfStock = product.stock <= 0;
  const lowStock = product.stock > 0 && product.stock < 5;

  const handleQuickAdd = async (): Promise<void> => {
    if (outOfStock || adding) return;
    setAdding(true);
    try {
      await addItem(product.id, 1, false);
      setJustAdded(true);
      window.setTimeout(() => setJustAdded(false), 1400);
    } catch {
      // Error surfaced via CartContext
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-kovexo-border bg-kovexo-surface transition-[transform,border-color] hover:-translate-y-0.5 hover:border-kovexo-indigo/60 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <Link
        to={`/products/${product.slug}`}
        className="relative block aspect-[16/10] overflow-hidden bg-kovexo-obsidian focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
      >
        <img
          src={product.imageUrl}
          alt={product.name}
          width={640}
          height={400}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        {lowStock && (
          <span className="absolute top-2.5 left-2.5 rounded-full border border-amber-400/40 bg-kovexo-obsidian/85 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 backdrop-blur tabular-nums">
            ¡Últimas {product.stock} uds!
          </span>
        )}
        {outOfStock && (
          <span className="absolute top-2.5 left-2.5 rounded-full border border-rose-500/40 bg-kovexo-obsidian/90 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300">
            Agotado
          </span>
        )}
        {mlScore !== undefined && mlScore > 0 && (
          <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full border border-kovexo-cyan/40 bg-kovexo-obsidian/85 px-2 py-0.5 text-[11px] font-semibold text-kovexo-cyan backdrop-blur tabular-nums">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {Math.round(Math.min(1, mlScore) * 100)}% afinidad
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-kovexo-cyan">
            {product.category?.name ?? 'Kovexo'}
          </span>
          <span className="text-[11px] text-slate-400 tabular-nums">Stock: {product.stock}</span>
        </div>

        <Link
          to={`/products/${product.slug}`}
          className="mt-1 block rounded-sm focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
        >
          <h3 className="line-clamp-1 text-base font-semibold text-white transition-colors group-hover:text-kovexo-cyan">
            {product.name}
          </h3>
        </Link>

        {mlReason ? (
          <p className="mt-1.5 line-clamp-2 rounded-md border border-kovexo-indigo/25 bg-kovexo-indigo/10 px-2.5 py-1.5 text-xs text-indigo-200">
            {mlReason}
          </p>
        ) : (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
            {product.description}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <span className="text-lg font-bold tracking-tight text-white tabular-nums">
            {formatPriceCents(product.priceCents)}
          </span>
          <button
            type="button"
            disabled={outOfStock || adding}
            onClick={() => void handleQuickAdd()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-[filter,background-color] focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 ${
              justAdded
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'bg-kovexo-indigo text-white hover:brightness-110'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Añadido
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {adding ? 'Añadiendo…' : 'Añadir'}
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
