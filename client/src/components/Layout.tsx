import type { JSX } from 'react';
import { Outlet } from 'react-router-dom';
import { CartDrawer } from './CartDrawer';
import { Navbar } from './Navbar';

export function Layout(): JSX.Element {
  return (
    <div className="flex min-h-screen flex-col bg-kovexo-obsidian text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-kovexo-indigo focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-kovexo-cyan"
      >
        Ir al contenido principal
      </a>
      <Navbar />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 focus:outline-none sm:px-6"
      >
        <Outlet />
      </main>
      <footer className="border-t border-kovexo-border/80 bg-kovexo-surface/60 py-6 text-center text-xs text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
          <span>
            © {new Date().getFullYear()} <span translate="no">Kovexo</span> · Plataforma E-Commerce
            Full Stack + ML
          </span>
          <span translate="no">PostgreSQL · Redis · PayPal v2 · FastAPI + scikit-learn</span>
        </div>
      </footer>
      <CartDrawer />
    </div>
  );
}
