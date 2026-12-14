import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CreditCard,
  Moon,
  PackageCheck,
  Sun,
  User,
  WalletCards,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateTrackerOwnerName } from '../lib/validation';
import { KwartaKoBrand, KwartaKoEmblem } from './KwartaKoBrand';
import { PWAInstallControl } from './PWAInstallControl';

function getInitialDark(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export function LandingPage() {
  const { enterWithName } = useAuth();
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDark, setIsDark] = useState(getInitialDark);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const toggleTheme = () => {
    const root = document.documentElement;
    const nextDark = !isDark;
    if (nextDark) {
      root.classList.add('dark');
      root.classList.remove('black');
      try {
        localStorage.setItem('peso_ledger_theme', 'dark');
      } catch {
        // ignore storage restrictions
      }
    } else {
      root.classList.remove('dark', 'black');
      try {
        localStorage.setItem('peso_ledger_theme', 'light');
      } catch {
        // ignore storage restrictions
      }
    }
    setIsDark(nextDark);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validateTrackerOwnerName(name);
    if (!check.valid) {
      setError(check.error ?? 'Please enter your name to open the dashboard.');
      return;
    }

    setSubmitting(true);
    try {
      await enterWithName(check.trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open your dashboard right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const focusNameInput = () => {
    inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    inputRef.current?.focus();
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="#top" aria-label="KwartaKo Home" className="shrink-0">
            <KwartaKoBrand size={36} interactive />
          </a>

          <nav aria-label="Landing Navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap">
              Features
            </a>
            <a href="#install" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap">
              Install App
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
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
              onClick={focusNameInput}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Open Dashboard
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-16 sm:pt-14 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Copy + Name Entry */}
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00A651]">
                Personal Finance Workspace · PHP (₱)
              </p>

              <h1
                style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.55rem)' }}
                className="font-display font-bold tracking-tight leading-[1.07] text-slate-900 dark:text-white text-balance"
              >
                Keep every peso, bill, and delivery in clear view.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Track Philippine banks and e-wallets, PayLater installments, upcoming commitments, and daily expenses in one structured ledger designed for calm daily check-ins.
              </p>

              {/* Name Entry Form */}
              <div className="pt-2 max-w-xl">
                <form
                  onSubmit={handleSubmit}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <label
                    htmlFor="landing-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Your Name
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={inputRef}
                        id="landing-name"
                        name="name"
                        type="text"
                        required
                        autoComplete="name"
                        maxLength={60}
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="Enter your name (e.g. Nicole)"
                        className="w-full min-h-[48px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00A651] focus:border-transparent"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#00A651] hover:bg-[#008f45] text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{submitting ? 'Opening...' : 'Enter Dashboard'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  {error ? (
                    <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-medium">
                      {error}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Enter your name to launch your personal KwartaKo dashboard right away.
                    </p>
                  )}
                </form>
              </div>
            </div>

            {/* Futuristic 3D Brand Showcase Card */}
            <div className="lg:col-span-5">
              <div className="relative rounded-2xl bg-[#031913] border border-emerald-900/70 p-6 sm:p-8 text-white overflow-hidden">
                {/* Architectural subtle grid */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(110, 231, 183, 0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(110, 231, 183, 0.16) 1px, transparent 1px)',
                    backgroundSize: '28px 28px',
                  }}
                />

                <div className="relative z-10 flex flex-col items-center text-center space-y-5">
                  <div className="p-4 rounded-2xl border border-emerald-400/20 bg-emerald-950/50">
                    <KwartaKoEmblem size={108} interactive />
                  </div>

                  <div>
                    <p className="font-display text-lg font-bold tracking-tight text-white">
                      Kwarta<span className="text-[#34D399]">Ko</span>
                    </p>
                    <p className="mt-1 text-xs text-emerald-100/70">
                      Interactive 3D Cashflow &amp; Accounts Ledger
                    </p>
                  </div>

                  <div className="w-full grid grid-cols-2 gap-2.5 text-left pt-2">
                    <div className="rounded-xl border border-emerald-800/70 bg-emerald-950/60 px-3.5 py-3">
                      <p className="text-[11px] text-emerald-300/80 font-medium">Cash &amp; Banks</p>
                      <p className="mt-0.5 text-xs font-semibold text-white">
                        BPI, BDO, GCash, Maya
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-800/70 bg-emerald-950/60 px-3.5 py-3">
                      <p className="text-[11px] text-emerald-300/80 font-medium">Scheduling</p>
                      <p className="mt-0.5 text-xs font-semibold text-white">
                        Asia/Manila Calendar
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-800/70 bg-emerald-950/60 px-3.5 py-3">
                      <p className="text-[11px] text-emerald-300/80 font-medium">Financing</p>
                      <p className="mt-0.5 text-xs font-semibold text-white">
                        PayLater &amp; Loans
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-800/70 bg-emerald-950/60 px-3.5 py-3">
                      <p className="text-[11px] text-emerald-300/80 font-medium">Deliveries</p>
                      <p className="mt-0.5 text-xs font-semibold text-white">
                        Order-to-Expense Link
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Bento Section */}
        <section id="features" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
            <div className="max-w-2xl space-y-2 mb-10">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#00A651]">
                Core Modules
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Built around everyday Philippine peso habits
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <article className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-6 flex flex-col justify-between gap-5">
                <div className="flex items-start justify-between gap-4">
                  <span className="font-mono-num text-xs font-semibold text-slate-400">01</span>
                  <WalletCards className="w-5 h-5 text-[#00A651] shrink-0" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Official Bank, E-Wallet &amp; Cash Accounts
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                    Separate your cash on hand from BPI, BDO, Metrobank, UnionBank, GCash, Maya, SeaBank, and GoTyme balances. Move funds with clean internal transfers and reconcile totals without distorting expense reports.
                  </p>
                </div>
              </article>

              <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-6 flex flex-col justify-between gap-5">
                <div className="flex items-start justify-between gap-4">
                  <span className="font-mono-num text-xs font-semibold text-slate-400">02</span>
                  <CalendarDays className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Interactive Expense Calendar
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Inspect daily spending, upcoming due bills, and delivery arrival dates across an Asia/Manila monthly grid.
                  </p>
                </div>
              </article>

              <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-6 flex flex-col justify-between gap-5">
                <div className="flex items-start justify-between gap-4">
                  <span className="font-mono-num text-xs font-semibold text-slate-400">03</span>
                  <CreditCard className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    PayLater &amp; Loan Schedules
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Monitor SPayLater, LazPayLater, credit installments, and monthly due dates while recording payments from real funding accounts.
                  </p>
                </div>
              </article>

              <article className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-6 flex flex-col justify-between gap-5">
                <div className="flex items-start justify-between gap-4">
                  <span className="font-mono-num text-xs font-semibold text-slate-400">04</span>
                  <PackageCheck className="w-5 h-5 text-[#00A651] shrink-0" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Orders &amp; Deliveries Connected to Expenses
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                    Log Shopee, Lazada, TikTok Shop, or custom store orders with courier status and payment type, then link delivered or COD purchases straight to your transaction history.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Cross-Platform Install Section */}
        <section id="install" className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
          <PWAInstallControl variant="card" />
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <KwartaKoBrand size={28} />
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-500 dark:text-slate-400">
            <span>Asia/Manila · Philippine Peso (₱)</span>
            <button
              type="button"
              onClick={focusNameInput}
              className="font-semibold text-[#00A651] hover:underline"
            >
              Enter Dashboard
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
