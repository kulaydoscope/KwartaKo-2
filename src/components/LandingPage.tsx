import { useState } from 'react';
import { ArrowRight, BarChart3, Package, Wallet, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { KwartaKoBrand } from './KwartaKoBrand';
import { PWAInstallControl } from './PWAInstallControl';

function getInitialDark(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export function LandingPage() {
  const { enterWithName, sessionNotice, clearSessionNotice } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDark, setIsDark] = useState(getInitialDark);

  const toggleTheme = () => {
    const root = document.documentElement;
    const nextDark = !isDark;
    if (nextDark) {
      root.classList.add('dark');
      root.classList.remove('black');
      try {
        localStorage.setItem('peso_ledger_theme', 'dark');
      } catch {
        // ignore
      }
    } else {
      root.classList.remove('dark', 'black');
      try {
        localStorage.setItem('peso_ledger_theme', 'light');
      } catch {
        // ignore
      }
    }
    setIsDark(nextDark);
  };

  const handleGetStarted = async () => {
    setLoading(true);
    setError(null);
    clearSessionNotice();
    try {
      await enterWithName('KwartaKo User');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start application.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <KwartaKoBrand size={36} />

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:block">
              <PWAInstallControl variant="compact" />
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleGetStarted}
              disabled={loading}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#00A651] hover:bg-[#008f45] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shadow-xs disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Opening...' : 'Get Started'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero & Features Main Content */}
      <main className="flex-1 flex flex-col justify-center max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-20">
        <div className="text-center space-y-6 max-w-3xl mx-auto">
          {/* Prominent KwartaKo Brand Identity Display (Larger than headline) */}
          <div className="flex flex-col items-center space-y-4">
            <div className="p-5 rounded-3xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 shadow-md">
              <KwartaKoBrand size={84} showWordmark={false} />
            </div>
            <h1
              style={{ fontSize: 'clamp(3rem, 6.5vw, 5.25rem)' }}
              className="font-display font-extrabold tracking-tight text-slate-900 dark:text-white"
            >
              Kwarta<span className="text-[#00A651]">Ko</span>
            </h1>
          </div>

          <h2
            style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.75rem)' }}
            className="font-display font-bold tracking-tight text-slate-800 dark:text-slate-100 leading-[1.12] text-balance pt-1"
          >
            Take Control of Your Money.
          </h2>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mx-auto">
            Your personal expense and financial tracker. Keep track of your spending, monitor your income, manage delivery expenses, and stay organized with your finances — all in one place.
          </p>

          <div className="pt-3">
            <button
              type="button"
              onClick={handleGetStarted}
              disabled={loading}
              className="min-h-[52px] inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-xl bg-[#00A651] hover:bg-[#008f45] text-white text-base font-semibold shadow-md transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              <span>{loading ? 'Opening Dashboard...' : 'Get Started'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>

          {(error || sessionNotice) && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-medium pt-1">
              {error || sessionNotice}
            </p>
          )}
        </div>

        {/* Three Feature Highlights Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-16 sm:mt-20">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs space-y-3 flex flex-col justify-between">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-[#00A651]">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Track Income &amp; Expenses
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Monitor where your money goes with categorized income and expense entries.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs space-y-3 flex flex-col justify-between">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-[#00A651]">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Manage Deliveries
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Keep delivery-related expenses and courier statuses organized in one place.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs space-y-3 flex flex-col justify-between">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-[#00A651]">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Understand Your Finances
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                View your financial activity, balances, and reports clearly in one place.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <KwartaKoBrand size={26} />
          <p>© KwartaKo · Personal Finance &amp; Expense Tracker</p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleGetStarted}
              className="text-[#00A651] font-semibold hover:underline cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
