import type { JSX } from 'react';
import { Outlet } from 'react-router-dom';
import { CartDrawer } from './CartDrawer';
import { Navbar } from './Navbar';

export function Layout(): JSX.Element {
  return (
    <div className="flex min-h-screen flex-col bg-kovexo-obsidian text-slate-100">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      <footer className="border-t border-kovexo-border/80 bg-kovexo-surface/60 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
          <span>© {new Date().getFullYear()} Kovexo · Plataforma E-Commerce Full Stack + ML</span>
          <span>PostgreSQL · Redis · PayPal v2 · FastAPI + scikit-learn</span>
        </div>
      </footer>
      <CartDrawer />
    </div>
  );
}
