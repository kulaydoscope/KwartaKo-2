import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Package,
  Wallet,
  Moon,
  Sun,
  Smartphone,
  Sparkles,
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
  ShieldCheck,
  Zap,
} from 'lucide-react';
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
    <div className="min-h-screen bg-[#F3F0E8] dark:bg-[#202321] text-[#343A35] dark:text-[#E9E6DC] flex flex-col justify-between selection:bg-[#858B7A]/20">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#FAF8F2]/90 dark:bg-[#202321]/90 backdrop-blur-md border-b border-[#E0DBD0] dark:border-[#3A403B]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <KwartaKoBrand size={36} />

          <div className="flex items-center gap-3">
            <div className="hidden sm:block">
              <PWAInstallControl variant="compact" />
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="btn-tactile-secondary p-2 min-h-[40px] min-w-[40px]"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#85877F]" />}
            </button>
            <button
              type="button"
              onClick={handleGetStarted}
              disabled={loading}
              className="btn-tactile-primary text-xs sm:text-sm"
            >
              {loading ? 'Opening...' : 'Launch KwartaKo'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero & Highlights */}
      <main className="flex-1 flex flex-col justify-center max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-20 space-y-24">
        {/* Hero Section */}
        <div className="text-center space-y-6 max-w-3xl mx-auto">
          {/* Brand Icon Display */}
          <div className="flex flex-col items-center space-y-4">
            <div className="p-5 rounded-3xl bg-[#FAF8F2] dark:bg-[#292E2A] border border-[#E0DBD0] dark:border-[#3A403B] shadow-sm">
              <KwartaKoBrand size={84} showWordmark={false} />
            </div>
            <h1
              style={{ fontSize: 'clamp(2.75rem, 6vw, 5rem)' }}
              className="font-display font-extrabold tracking-tight text-[#343A35] dark:text-[#E9E6DC]"
            >
              Kwarta<span className="text-[#858B7A] dark:text-[#A6AD98]">Ko</span>
            </h1>
          </div>

          <h2
            style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.75rem)' }}
            className="font-display font-bold tracking-tight text-[#343A35] dark:text-[#E9E6DC] leading-[1.15] text-balance"
          >
            Refined Personal Finance for Everyday Philippines.
          </h2>

          <p className="text-base sm:text-lg text-[#85877F] dark:text-[#AAAFA5] leading-relaxed max-w-2xl mx-auto">
            Experience effortless financial clarity. Track your peso accounts, monitor online purchases, plan upcoming bills, and sync seamlessly across all your devices.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleGetStarted}
              disabled={loading}
              className="btn-tactile-primary text-base px-8 py-3.5 min-h-[50px] shadow-md"
            >
              <span>{loading ? 'Opening Workspace...' : 'Get Started Now'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>

          {(error || sessionNotice) && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 font-medium pt-1">
              {error || sessionNotice}
            </p>
          )}
        </div>

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="apple-card p-6 sm:p-7 space-y-3 flex flex-col justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#ECE8DE] dark:bg-[#343A35] flex items-center justify-center text-[#858B7A] dark:text-[#A6AD98]">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-[#343A35] dark:text-[#E9E6DC]">
                Accounts &amp; Fund Transfers
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-[#85877F] dark:text-[#AAAFA5] leading-relaxed">
                Connect cash, banks, and e-wallets. Transfer between accounts with receipt attachment proof.
              </p>
            </div>
          </div>

          <div className="apple-card p-6 sm:p-7 space-y-3 flex flex-col justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#ECE8DE] dark:bg-[#343A35] flex items-center justify-center text-[#858B7A] dark:text-[#A6AD98]">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-[#343A35] dark:text-[#E9E6DC]">
                Purchases &amp; Deliveries
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-[#85877F] dark:text-[#AAAFA5] leading-relaxed">
                Monitor parcels from Shopee, TikTok Shop, and Lazada. Link deliveries directly into expense history.
              </p>
            </div>
          </div>

          <div className="apple-card p-6 sm:p-7 space-y-3 flex flex-col justify-between">
            <div className="w-10 h-10 rounded-xl bg-[#ECE8DE] dark:bg-[#343A35] flex items-center justify-center text-[#858B7A] dark:text-[#A6AD98]">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-[#343A35] dark:text-[#E9E6DC]">
                Instant Multi-Device Sync
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-[#85877F] dark:text-[#AAAFA5] leading-relaxed">
                Real-time updates propagate across browsers, tabs, and phones without lag or data loss.
              </p>
            </div>
          </div>
        </div>

        {/* MOBILE APPLICATION ANNOUNCEMENT SECTION */}
        <section
          aria-label="Mobile Application Preview"
          className="relative overflow-hidden apple-card p-8 sm:p-12 border-[#E0DBD0] dark:border-[#3A403B]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Announcement Copy */}
            <div className="lg:col-span-7 space-y-5 text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECE8DE] dark:bg-[#343A35] border border-[#E0DBD0] dark:border-[#444C45]">
                <Sparkles className="w-3.5 h-3.5 text-[#858B7A] dark:text-[#A6AD98]" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#343A35] dark:text-[#E9E6DC]">
                  Coming Soon · Dedicated Native Mobile Experience
                </span>
              </div>

              <h3
                style={{ fontSize: 'clamp(1.75rem, 3vw, 2.5rem)' }}
                className="font-display font-bold tracking-tight text-[#343A35] dark:text-[#E9E6DC] leading-tight"
              >
                Your finances, wherever life takes you.
              </h3>

              <p className="text-sm sm:text-base text-[#85877F] dark:text-[#AAAFA5] leading-relaxed">
                KwartaKo is evolving beyond the browser. A dedicated mobile experience is in development to make managing your money even more convenient.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                <div className="flex items-center gap-2.5 text-xs text-[#343A35] dark:text-[#E9E6DC]">
                  <div className="w-6 h-6 rounded-lg bg-[#ECE8DE] dark:bg-[#343A35] flex items-center justify-center text-[#858B7A]">
                    <Zap className="w-3.5 h-3.5" />
                  </div>
                  <span>Instant receipt snap &amp; scan</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-[#343A35] dark:text-[#E9E6DC]">
                  <div className="w-6 h-6 rounded-lg bg-[#ECE8DE] dark:bg-[#343A35] flex items-center justify-center text-[#858B7A]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </div>
                  <span>Biometric face &amp; fingerprint lock</span>
                </div>
              </div>

              <div className="pt-3">
                <button
                  type="button"
                  onClick={handleGetStarted}
                  className="btn-tactile-secondary text-xs sm:text-sm"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Try Web PWA While You Wait</span>
                </button>
              </div>
            </div>

            {/* Smartphone Mockup */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-64 sm:w-72 rounded-[42px] p-3 bg-[#343A35] dark:bg-[#1A1D1B] shadow-2xl border-4 border-[#242825] dark:border-[#2F3530] transform transition-transform hover:-translate-y-1 duration-300">
                {/* Speaker Notch */}
                <div className="absolute top-5 left-1/2 -translate-x-1/2 w-20 h-4 bg-[#242825] rounded-full z-20 flex items-center justify-center">
                  <div className="w-2.5 h-2.5 rounded-full bg-black/60" />
                </div>

                {/* Screen Content */}
                <div className="relative rounded-[32px] overflow-hidden bg-[#F3F0E8] dark:bg-[#202321] text-[#343A35] dark:text-[#E9E6DC] p-4 pt-10 space-y-3.5 select-none pointer-events-none">
                  {/* In-Development Badge floating on screen */}
                  <div className="flex items-center justify-between pb-1">
                    <span className="text-[10px] font-bold text-[#85877F]">KwartaKo Mobile</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-[9px] font-bold">
                      In Development
                    </span>
                  </div>

                  {/* Mock Mini Balance Card */}
                  <div className="p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#292E2A] border border-[#E0DBD0] dark:border-[#3A403B] shadow-xs">
                    <p className="text-[10px] text-[#85877F] dark:text-[#AAAFA5]">Net Balance</p>
                    <p className="font-mono-num text-xl font-bold text-[#343A35] dark:text-[#E9E6DC] mt-0.5">
                      ₱ 148,250.00
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-[10px]">
                      <span className="text-[#6B8E70] font-semibold">+₱42,000.00</span>
                      <span className="text-[#85877F]">this month</span>
                    </div>
                  </div>

                  {/* Mock Quick Action Buttons */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="p-2 rounded-xl bg-[#FAF8F2] dark:bg-[#292E2A] border border-[#E0DBD0] dark:border-[#3A403B] text-center">
                      <TrendingDown className="w-3.5 h-3.5 text-[#C86D56] mx-auto mb-0.5" />
                      <span className="text-[9px] font-semibold text-[#C86D56]">Expense</span>
                    </div>
                    <div className="p-2 rounded-xl bg-[#FAF8F2] dark:bg-[#292E2A] border border-[#E0DBD0] dark:border-[#3A403B] text-center">
                      <TrendingUp className="w-3.5 h-3.5 text-[#6B8E70] mx-auto mb-0.5" />
                      <span className="text-[9px] font-semibold text-[#6B8E70]">Income</span>
                    </div>
                    <div className="p-2 rounded-xl bg-[#FAF8F2] dark:bg-[#292E2A] border border-[#E0DBD0] dark:border-[#3A403B] text-center">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-[#6C7D8E] mx-auto mb-0.5" />
                      <span className="text-[9px] font-semibold text-[#6C7D8E]">Transfer</span>
                    </div>
                  </div>

                  {/* Mock Activity List */}
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[10px] font-semibold text-[#85877F] dark:text-[#AAAFA5]">Recent</p>
                    <div className="flex items-center justify-between p-2 rounded-xl bg-[#FAF8F2] dark:bg-[#292E2A] border border-[#E0DBD0] dark:border-[#3A403B]">
                      <div className="min-w-0">
                        <p className="text-[10px] font-medium truncate">Grocery Market</p>
                        <p className="text-[8px] text-[#85877F]">GCash · Today</p>
                      </div>
                      <span className="text-[10px] font-mono-num font-semibold text-[#C86D56]">-₱1,420</span>
                    </div>
                    <div className="flex items-center justify-between p-2 rounded-xl bg-[#FAF8F2] dark:bg-[#292E2A] border border-[#E0DBD0] dark:border-[#3A403B]">
                      <div className="min-w-0">
                        <p className="text-[10px] font-medium truncate">Salary Proceeds</p>
                        <p className="text-[8px] text-[#85877F]">BPI · Yesterday</p>
                      </div>
                      <span className="text-[10px] font-mono-num font-semibold text-[#6B8E70]">+₱45,000</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#85877F] dark:text-[#AAAFA5]">
          <KwartaKoBrand size={26} />
          <p>© KwartaKo · Personal Finance &amp; Purchases Tracker</p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleGetStarted}
              className="text-[#343A35] dark:text-[#E9E6DC] font-semibold hover:underline cursor-pointer"
            >
              Launch Dashboard
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
