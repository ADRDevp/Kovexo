import { useEffect, useState, type JSX } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LogIn,
  LogOut,
  Package,
  Search,
  Shield,
  ShoppingBag,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { KovexoLogo } from './KovexoLogo';

export function Navbar(): JSX.Element {
  const { user, isAdmin, logout } = useAuth();
  const { cart, openCart } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlSearch = location.pathname === '/' ? (searchParams.get('search') ?? '') : '';
  const [searchInput, setSearchInput] = useState(urlSearch);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (location.pathname === '/' && trimmed === urlSearch) {
      return;
    }
    if (location.pathname !== '/' && trimmed.length === 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (location.pathname === '/') {
        const next = new URLSearchParams(searchParams);
        if (trimmed) {
          next.set('search', trimmed);
          next.delete('page');
        } else {
          next.delete('search');
        }
        setSearchParams(next, { replace: true });
      } else if (trimmed) {
        navigate(`/?search=${encodeURIComponent(trimmed)}`);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchInput, location.pathname, urlSearch, searchParams, setSearchParams, navigate]);

  const handleLogout = (): void => {
    logout();
    if (location.pathname.startsWith('/admin') || location.pathname.startsWith('/orders')) {
      navigate('/');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-kovexo-border bg-kovexo-surface/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            to="/"
            aria-label="Inicio Kovexo"
            className="rounded-lg focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
          >
            <KovexoLogo />
          </Link>
          <nav
            aria-label="Navegación principal"
            className="hidden items-center gap-5 text-sm font-medium text-slate-300 md:flex"
          >
            <Link
              to="/"
              className={`rounded-md px-1 py-0.5 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none ${
                location.pathname === '/' ? 'text-white' : ''
              }`}
            >
              Catálogo
            </Link>
            {user && (
              <Link
                to="/orders"
                className={`inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none ${
                  location.pathname === '/orders' ? 'text-white' : ''
                }`}
              >
                <Package className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Mis Pedidos
              </Link>
            )}
            {isAdmin && (
              <Link
                to="/admin"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none ${
                  location.pathname === '/admin'
                    ? 'border-kovexo-cyan bg-kovexo-cyan/15 text-kovexo-cyan'
                    : 'border-kovexo-indigo/50 bg-kovexo-indigo/15 text-indigo-200 hover:border-kovexo-cyan/60 hover:text-white'
                }`}
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                Panel Admin
              </Link>
            )}
          </nav>
        </div>

        <div className="order-3 w-full sm:order-2 sm:max-w-xs md:max-w-sm lg:max-w-md">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              name="search"
              autoComplete="off"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar audio, gaming, movilidad…"
              aria-label="Buscar productos"
              className="w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian/90 py-2 pr-8 pl-9 text-sm text-slate-100 placeholder-slate-500 transition-colors focus:border-kovexo-indigo focus-visible:ring-2 focus-visible:ring-kovexo-indigo focus-visible:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Limpiar búsqueda"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded text-slate-400 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="order-2 flex items-center gap-2.5 sm:order-3">
          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-lg border border-kovexo-border bg-kovexo-obsidian/60 px-2.5 py-1.5 text-xs lg:flex">
                <UserIcon className="h-3.5 w-3.5 text-kovexo-cyan" aria-hidden="true" />
                <span className="max-w-[120px] truncate font-medium text-slate-200">
                  {user.name}
                </span>
                {isAdmin && (
                  <span className="rounded bg-kovexo-indigo/25 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-300">
                    Admin
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
                className="inline-flex items-center gap-1.5 rounded-lg border border-kovexo-border bg-kovexo-obsidian px-2.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-kovexo-indigo hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
            >
              <LogIn className="h-4 w-4 text-kovexo-cyan" aria-hidden="true" />
              Entrar
            </Link>
          )}

          <button
            type="button"
            onClick={openCart}
            aria-label="Abrir carrito"
            className="relative inline-flex items-center gap-2 rounded-lg bg-kovexo-indigo px-3.5 py-2 text-sm font-semibold text-white transition-[filter,background-color] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Carrito</span>
            <span
              data-testid="cart-badge"
              className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-kovexo-obsidian/90 px-1.5 py-0.5 text-xs font-bold text-kovexo-cyan tabular-nums"
            >
              {cart.totalItems}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile secondary navigation */}
      <nav
        aria-label="Navegación móvil"
        className="flex items-center gap-4 border-t border-kovexo-border/60 px-4 py-2 text-xs font-medium text-slate-300 md:hidden"
      >
        <Link
          to="/"
          className="rounded px-1 py-0.5 hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
        >
          Catálogo
        </Link>
        {user && (
          <Link
            to="/orders"
            className="rounded px-1 py-0.5 hover:text-white focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
          >
            Mis Pedidos
          </Link>
        )}
        {isAdmin && (
          <Link
            to="/admin"
            className="rounded px-1 py-0.5 font-semibold text-kovexo-cyan focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none"
          >
            Panel Admin
          </Link>
        )}
      </nav>
    </header>
  );
}
