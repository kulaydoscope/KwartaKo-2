import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Calculator,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  CloudOff,
  LayoutDashboard,
  ListOrdered,
  Loader2,
  LogOut,
  Menu,
  Moon,
  MoreHorizontal,
  Package,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  UserCircle2,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { formatDateDisplay } from '../lib/financeMath';
import type { TransactionType } from '../types/finance';
import { ConfirmModal } from './ConfirmModal';
import { KwartaKoBrand } from './KwartaKoBrand';
import { PWAInstallControl } from './PWAInstallControl';
import { PWAUpdateBanner } from './PWAUpdateBanner';

export type NavSection =
  | 'dashboard'
  | 'income'
  | 'expenses'
  | 'future-expenses'
  | 'transactions'
  | 'calendar'
  | 'accounts'
  | 'deliveries'
  | 'reports'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'income', label: 'Income', icon: ArrowDownLeft },
  { id: 'expenses', label: 'Expenses', icon: ArrowUpRight },
  { id: 'future-expenses', label: 'Future Expenses', icon: CalendarClock },
  { id: 'transactions', label: 'Transactions', icon: ListOrdered },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'accounts', label: 'Accounts & Loans', icon: Wallet },
  { id: 'deliveries', label: 'Orders & Deliveries', icon: Package },
  { id: 'reports', label: 'Reports & Budget', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  income: 'Income Tracker',
  expenses: 'Expense Tracker',
  'future-expenses': 'Future Expenses',
  transactions: 'Transaction History',
  calendar: 'Expense Calendar',
  accounts: 'Accounts & Financing',
  deliveries: 'Orders & Deliveries',
  reports: 'Reports & Budget',
  settings: 'Settings',
};

const MOBILE_SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  income: 'Income',
  expenses: 'Expenses',
  'future-expenses': 'Future Bills',
  transactions: 'History',
  calendar: 'Calendar',
  accounts: 'Accounts',
  deliveries: 'Orders',
  reports: 'Reports',
  settings: 'Settings',
};

const MORE_SHEET_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'income', label: 'Income', icon: ArrowDownLeft },
  { id: 'expenses', label: 'Expenses', icon: ArrowUpRight },
  { id: 'future-expenses', label: 'Future Expenses', icon: CalendarClock },
  { id: 'deliveries', label: 'Orders & Deliveries', icon: Package },
  { id: 'reports', label: 'Reports & Budget', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface LayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenQuickAdd: (initialType?: TransactionType) => void;
  onOpenConflicts: () => void;
  onOpenMigration: () => void;
  children: ReactNode;
}

export function Layout({
  activeSection,
  onNavigate,
  onOpenQuickAdd,
  onOpenConflicts,
  onOpenMigration,
  children,
}: LayoutProps) {
  const { user, logout } = useAuth();
  const {
    preferences,
    toggleTheme,
    todayIso,
    deliveries,
    futureExpenses,
    calcMode,
    setCalcMode,
    syncStatus,
    syncError,
    pendingCount,
    conflicts,
    legacyLocalData,
    retryPendingSync,
    discardPendingSyncAndReload,
  } = useFinance();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [logoutGuardOpen, setLogoutGuardOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);

  const activeDeliveriesCount = deliveries.filter(
    (d) => d.status !== 'Delivered' && d.status !== 'Cancelled'
  ).length;
  const pendingFutureCount = futureExpenses.filter((f) => f.status === 'Pending').length;

  const handleToggleCalc = () => {
    setCalcMode(calcMode === 'expanded' ? 'minimized' : 'expanded');
  };

  const handleNavClick = (section: NavSection) => {
    onNavigate(section);
    setMobileOpen(false);
    setMoreSheetOpen(false);
  };

  const handleSignOutClick = async () => {
    setMoreSheetOpen(false);
    if (pendingCount > 0 || conflicts.length > 0) {
      setLogoutGuardOpen(true);
      return;
    }
    setLogoutBusy(true);
    try {
      await logout();
    } finally {
      setLogoutBusy(false);
    }
  };

  const renderSyncBadge = () => {
    if (syncStatus === 'loading') {
      return (
        <span
          data-testid="sync-status"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Loading records</span>
        </span>
      );
    }
    if (syncStatus === 'saving') {
      return (
        <span
          data-testid="sync-status"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap shrink-0"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Saving</span>
        </span>
      );
    }
    if (syncStatus === 'offline_pending') {
      return (
        <button
          type="button"
          data-testid="sync-status"
          onClick={() => retryPendingSync()}
          title={syncError ?? 'Click to retry syncing pending changes'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
        >
          <CloudOff className="w-3.5 h-3.5" />
          <span>
            Offline — changes pending{pendingCount > 0 ? ` (${pendingCount})` : ''}
          </span>
        </button>
      );
    }
    if (syncStatus === 'failed') {
      return (
        <button
          type="button"
          data-testid="sync-status"
          onClick={() => (conflicts.length > 0 ? onOpenConflicts() : retryPendingSync())}
          title={syncError ?? 'Synchronization failed'}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:underline whitespace-nowrap shrink-0"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Synchronization failed</span>
        </button>
      );
    }
    return (
      <span
        data-testid="sync-status"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0"
      >
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Saved to cloud</span>
      </span>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <a
          href="#dashboard"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('dashboard');
          }}
        >
          <KwartaKoBrand />
        </a>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {user && (
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">Tracker Owner</p>
          <div className="mt-1 flex items-center gap-2 min-w-0">
            <UserCircle2 className="w-4 h-4 text-[#00A651] shrink-0" />
            <span
              data-testid="tracker-owner-name"
              className="text-sm font-semibold text-slate-900 dark:text-white truncate"
            >
              {user.trackerOwnerName}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            @{user.username}
          </p>
        </div>
      )}

      <nav aria-label="Primary Navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          const count =
            item.id === 'deliveries'
              ? activeDeliveriesCount
              : item.id === 'future-expenses'
                ? pendingFutureCount
                : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[42px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#00A651] text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {count > 0 && (
                <span
                  className={`text-xs font-mono-num ${
                    active ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
        <PWAInstallControl variant="sidebar" />
        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
          <span>Today (Manila)</span>
          <span className="font-mono-num font-medium text-slate-800 dark:text-slate-200">
            {formatDateDisplay(todayIso)}
          </span>
        </div>
        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
          <span>Currency</span>
          <span className="font-mono-num font-medium text-slate-800 dark:text-slate-200">PHP (₱)</span>
        </div>
        <button
          type="button"
          onClick={handleSignOutClick}
          disabled={logoutBusy}
          className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{logoutBusy ? 'Signing out...' : 'Sign Out'}</span>
        </button>
      </div>
    </div>
  );

  const isMoreSectionActive = MORE_SHEET_ITEMS.some((m) => m.id === activeSection);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-3 flex items-center justify-between gap-2 sm:gap-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-base sm:text-xl font-bold text-slate-900 dark:text-white truncate">
              <span className="sm:hidden">{MOBILE_SECTION_TITLES[activeSection]}</span>
              <span className="hidden sm:inline">{SECTION_TITLES[activeSection]}</span>
            </h1>
            <div className="hidden sm:flex items-center pl-3 border-l border-slate-200 dark:border-slate-800">
              {renderSyncBadge()}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:block">
              <PWAInstallControl variant="compact" />
            </div>

            <button
              type="button"
              onClick={handleToggleCalc}
              aria-label="Open calculator"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Calculator</span>
            </button>

            <button
              type="button"
              onClick={() => toggleTheme()}
              aria-label={preferences.theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {preferences.theme === 'light' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span className="hidden md:inline">Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-teal-400" />
                  <span className="hidden md:inline">
                    {preferences.theme === 'black' ? 'Black Mode' : 'Dark Mode'}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onOpenQuickAdd('expense')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Quick Add</span>
            </button>
          </div>
        </header>

        {/* Mobile Sync Bar */}
        <div className="sm:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between gap-2">
          {renderSyncBadge()}
          {user && (
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {user.trackerOwnerName}
            </span>
          )}
        </div>

        {/* Actionable Sync Error / Conflict / Local Migration Banners */}
        {(conflicts.length > 0 || (syncStatus === 'failed' && syncError) || legacyLocalData) && (
          <div className="px-4 sm:px-6 pt-4 space-y-2">
            {conflicts.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {conflicts.length} synchronization {conflicts.length === 1 ? 'conflict' : 'conflicts'} detected
                    </p>
                    <p className="opacity-90 mt-0.5">
                      Another active session modified a record while you were editing. Review changes before saving.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenConflicts}
                  className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  Resolve Conflicts
                </button>
              </div>
            )}

            {syncStatus === 'failed' && syncError && conflicts.length === 0 && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <p className="text-xs text-red-800 dark:text-red-200">{syncError}</p>
                <button
                  type="button"
                  onClick={() => retryPendingSync()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Sync</span>
                </button>
              </div>
            )}

            {legacyLocalData && (
              <div
                role="status"
                className="rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="text-xs text-teal-900 dark:text-teal-200">
                  <p className="font-semibold">
                    Existing local browser KwartaKo data found ({legacyLocalData.transactions.length} transactions,{' '}
                    {legacyLocalData.futureExpenses.length} future expenses, {legacyLocalData.deliveries.length}{' '}
                    orders)
                  </p>
                  <p className="opacity-90 mt-0.5">
                    Review and confirm whether these local records belong to @{user?.username} before importing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenMigration}
                  className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  Review &amp; Migrate
                </button>
              </div>
            )}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5">
          {[
            { id: 'dashboard' as const, label: 'Home', icon: LayoutDashboard },
            { id: 'transactions' as const, label: 'History', icon: ListOrdered },
            { id: 'calendar' as const, label: 'Calendar', icon: CalendarDays },
            { id: 'accounts' as const, label: 'Accounts', icon: Wallet },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`min-h-[54px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium ${
                  active ? 'text-[#00A651]' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreSheetOpen((v) => !v)}
            aria-expanded={moreSheetOpen}
            className={`min-h-[54px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium ${
              moreSheetOpen || isMoreSectionActive ? 'text-[#00A651]' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Bottom Sheet */}
      {moreSheetOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMoreSheetOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More navigation options"
            className="relative z-10 rounded-t-2xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 max-h-[80vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                More Sections
              </span>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                aria-label="Close menu"
                className="p-2 rounded-lg text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {MORE_SHEET_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`min-h-[48px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-xs font-semibold ${
                      active
                        ? 'border-[#00A651] bg-emerald-50 dark:bg-emerald-950/40 text-[#00A651]'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <PWAInstallControl variant="sidebar" />
              <button
                type="button"
                onClick={handleSignOutClick}
                disabled={logoutBusy}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <LogOut className="w-4 h-4" />
                <span>{logoutBusy ? 'Signing out...' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <PWAUpdateBanner />

      <ConfirmModal
        isOpen={logoutGuardOpen}
        title="Unsynchronized Changes Pending"
        message={`You have ${pendingCount} offline queued ${pendingCount === 1 ? 'change' : 'changes'}${conflicts.length > 0 ? ` and ${conflicts.length} unresolved conflict(s)` : ''} for @${user?.username ?? 'this account'}. What would you like to do before signing out?`}
        onClose={() => setLogoutGuardOpen(false)}
        actions={[
          {
            label: 'Cancel',
            variant: 'secondary',
            onClick: () => setLogoutGuardOpen(false),
          },
          {
            label: 'Retry Sync & Sign Out',
            variant: 'primary',
            onClick: async () => {
              const ok = await retryPendingSync();
              if (ok) {
                setLogoutGuardOpen(false);
                await logout();
              }
            },
          },
          {
            label: 'Keep Pending for This Account & Sign Out',
            variant: 'secondary',
            onClick: async () => {
              setLogoutGuardOpen(false);
              await logout();
            },
          },
          {
            label: 'Discard Pending & Sign Out',
            variant: 'danger',
            onClick: async () => {
              await discardPendingSyncAndReload();
              setLogoutGuardOpen(false);
              await logout();
            },
          },
        ]}
      />
    </div>
  );
}
