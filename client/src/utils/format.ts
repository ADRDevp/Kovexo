import type { OrderStatus, RecommendationStrategy } from '@kovexo/shared';

export function formatPriceCents(priceCents: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
  }).format(priceCents / 100);
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return isoDate;
}

export function getStrategyBadge(strategy: RecommendationStrategy): {
  label: string;
  className: string;
} {
  switch (strategy) {
    case 'COLLABORATIVE_HYBRID':
    case 'COLLABORATIVE_FILTERING':
    case 'HYBRID':
      return {
        label: 'IA Colaborativa',
        className: 'border-kovexo-cyan/40 bg-kovexo-cyan/10 text-kovexo-cyan',
      };
    case 'COLD_START_TRENDING':
      return {
        label: 'Tendencias',
        className: 'border-kovexo-indigo/40 bg-kovexo-indigo/15 text-indigo-300',
      };
    case 'CONTENT_BASED':
      return {
        label: 'Afinidad Semántica',
        className: 'border-violet-400/40 bg-violet-500/15 text-violet-300',
      };
    case 'CATEGORY_FALLBACK':
      return {
        label: 'Misma Categoría',
        className: 'border-slate-600 bg-slate-800/80 text-slate-300',
      };
    case 'POPULAR_FALLBACK':
    case 'POPULARITY_FALLBACK':
    default:
      return {
        label: 'Populares',
        className: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
      };
  }
}

export function getOrderStatusBadge(status: OrderStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'PAID':
      return {
        label: 'Pagado',
        className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
      };
    case 'SHIPPED':
      return {
        label: 'Enviado',
        className: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
      };
    case 'DELIVERED':
      return {
        label: 'Entregado',
        className: 'border-kovexo-indigo/40 bg-kovexo-indigo/15 text-indigo-300',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelado',
        className: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
      };
    case 'PENDING':
    default:
      return {
        label: 'Pendiente',
        className: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
      };
  }
}
