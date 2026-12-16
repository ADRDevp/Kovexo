import { useState, type FormEvent, type JSX } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Sparkles, User as UserIcon } from 'lucide-react';
import { KovexoLogo } from '../components/KovexoLogo';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';

export function AuthPage(): JSX.Element {
  const { login, register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialMode = location.pathname === '/register' ? 'register' : 'login';
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redirectTo = searchParams.get('redirect') ?? '/';

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Completa correo electrónico y contraseña.');
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      setError('Ingresa un nombre válido (mínimo 2 caracteres).');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser =
        mode === 'login'
          ? await login({ email: email.trim(), password })
          : await register({ name: name.trim(), email: email.trim(), password });

      navigate(loggedUser.role === 'ADMIN' && redirectTo === '/' ? '/admin' : redirectTo);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error de autenticación');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (
    demoEmail: string,
    demoPassword: string,
    target: string,
  ): Promise<void> => {
    setError(null);
    setSubmitting(true);
    try {
      await login({ email: demoEmail, password: demoPassword });
      navigate(target);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo iniciar sesión demo');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-2xl border border-kovexo-border bg-kovexo-surface p-6 shadow-xl sm:p-8">
        <div className="flex flex-col items-center text-center">
          <KovexoLogo />
          <h1 className="mt-4 text-xl font-bold text-balance text-white">
            {mode === 'login' ? 'Bienvenido de vuelta' : 'Crea tu cuenta en Kovexo'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Accede a recomendaciones ML personalizadas, historial de pedidos y checkout rápido.
          </p>
        </div>

        {/* Mode switch */}
        <div className="mt-6 grid grid-cols-2 rounded-xl border border-kovexo-border bg-kovexo-obsidian p-1 text-xs font-semibold">
          <button
            type="button"
            aria-pressed={mode === 'login'}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 transition-colors focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none ${
              mode === 'login' ? 'bg-kovexo-indigo text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            aria-pressed={mode === 'register'}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-lg py-2 transition-colors focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none ${
              mode === 'register'
                ? 'bg-kovexo-indigo text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Crear Cuenta
          </button>
        </div>

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300">
                Nombre completo
              </label>
              <input
                id="auth-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Lucía Mendoza…"
                className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-kovexo-indigo focus-visible:ring-2 focus-visible:ring-kovexo-indigo focus-visible:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
              Correo electrónico
            </label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@correo.dev…"
              className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-kovexo-indigo focus-visible:ring-2 focus-visible:ring-kovexo-indigo focus-visible:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
              Contraseña
            </label>
            <input
              id="auth-password"
              name="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••…"
              className="mt-1 w-full rounded-lg border border-kovexo-border bg-kovexo-obsidian px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-kovexo-indigo focus-visible:ring-2 focus-visible:ring-kovexo-indigo focus-visible:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-kovexo-indigo py-2.5 text-sm font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:opacity-60"
          >
            {submitting ? 'Procesando…' : mode === 'login' ? 'Entrar a Kovexo' : 'Registrarme'}
          </button>
        </form>

        {/* One-Click Demo Access */}
        <div className="mt-6 border-t border-kovexo-border pt-5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-kovexo-cyan">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Acceso Rápido Demo (Evaluación)
          </div>
          <div className="mt-3 grid gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDemoLogin('customer1@kovexo.dev', 'Customer123!', '/')}
              className="flex items-center justify-between rounded-xl border border-kovexo-border bg-kovexo-obsidian px-3.5 py-2.5 text-left text-xs transition-colors hover:border-kovexo-indigo/60 focus-visible:ring-2 focus-visible:ring-kovexo-cyan focus-visible:outline-none disabled:opacity-60"
            >
              <span className="inline-flex items-center gap-2 font-semibold text-slate-200">
                <UserIcon className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Entrar como Cliente Demo
              </span>
              <span translate="no" className="text-[11px] text-slate-400">
                customer1@kovexo.dev
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
