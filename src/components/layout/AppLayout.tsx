import { useMemo, useCallback, useState } from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { LayoutDashboard, ArrowRightLeft, Users, PieChart, User, Palmtree } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { cn } from '../../utils/cn';
import { useStore } from '../../store/useStore';
import { useAuthStore } from '../../store/useAuthStore';
import { calculateBudget } from '../../features/budget/budgetEngine';
import { InstallPrompt } from '../ui/InstallPrompt';
import { Logo } from '../ui/Logo';

import { useCurrentDate } from '../../hooks/useCurrentDate';
import { formatCurrency as formatCurrencyUtil } from '../../utils/currencyUtils';
import { useAppUpdate } from '../../hooks/useAppUpdate';
import { useHardwareBackButton } from '../../hooks/useHardwareBackButton';
import { UpdateModal } from '../modals/UpdateModal';
import { NetworkStatusPill } from '../ui/NetworkStatusPill';

const navItems = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Transactions', path: '/transactions', icon: ArrowRightLeft },
  { name: 'People', path: '/people', icon: Users },
  { name: 'Groups', path: '/groups', icon: Palmtree },
  { name: 'Insights', path: '/insights', icon: PieChart },
];

export function AppLayout() {
  const config = useStore((state) => state.config);
  const transactions = useStore((state) => state.transactions);
  const profile = useAuthStore((state) => state.profile);
  const user = useAuthStore((state) => state.user);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const showAvatar = Boolean(profile?.avatarUrl && failedAvatarUrl !== profile.avatarUrl);
  const todayDateStr = useCurrentDate();

  useHardwareBackButton();

  const stats = useMemo(
    () => calculateBudget(config, transactions, todayDateStr),
    [config, transactions, todayDateStr]
  );

  const currency = config.currency || '₹';
  const formatCurrency = useCallback((val: number) => formatCurrencyUtil(val, currency), [currency]);
  const isNative = Capacitor.isNativePlatform();
  const update = useAppUpdate(isNative);

  return (
    <div className="flex h-screen bg-[var(--color-bg-light)] text-[var(--color-dark)] overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-[var(--color-surface)] border border-[var(--color-gray-light)] rounded-3xl my-3 ml-3 shadow-sm shrink-0 overflow-hidden">
        <div className="p-6 border-b border-[var(--color-gray-light)]">
          <Logo size="md" />
        </div>
        
        <nav className="flex-1 px-3 space-y-1.5 mt-4">
          {navItems.map((item) => (
            <NavLink
              key={item.name}
              to={item.path}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-bold text-sm transition-all',
                  isActive
                    ? 'bg-[var(--color-primary)] text-white shadow-md'
                    : 'text-[var(--color-gray-dark)] hover:bg-[var(--color-surface-light)] hover:text-[var(--color-dark)]'
                )
              }
            >
              <item.icon size={18} />
              {item.name}
            </NavLink>
          ))}
        </nav>

        {/* Sidebar Footer Info */}
        <div className="p-4 mt-auto border-t border-[var(--color-gray-light)] space-y-3">
          <div className="bg-[var(--color-surface-light)] rounded-2xl p-3.5 border border-[var(--color-gray-light)]">
            <p className="text-[10px] text-[var(--color-gray-dark)] font-bold uppercase tracking-wider mb-0.5">Money Left</p>
            <p className="text-xl font-extrabold text-[var(--color-dark)]">{formatCurrency(stats.moneyLeft)}</p>
            <p className="text-[11px] text-[var(--color-gray-dark)] font-medium mt-0.5">
              Allowance: {formatCurrency(stats.baseDailyBudget)}/day
            </p>
          </div>

          <NavLink 
            to="/profile"
            className={({ isActive }) => 
              cn(
                "flex items-center gap-3 px-2 py-1.5 rounded-xl transition-all cursor-pointer",
                isActive ? "bg-[var(--color-surface-light)] shadow-sm" : "hover:bg-[var(--color-surface-light)]"
              )
            }
          >
            <div className="w-9 h-9 bg-gradient-to-br from-red-500 to-amber-500 rounded-full flex items-center justify-center font-bold text-white text-sm shadow-sm shrink-0 overflow-hidden">
              {showAvatar && profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt="Avatar"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedAvatarUrl(profile.avatarUrl)}
                  className="w-full h-full object-cover"
                />
              ) : (
                (profile?.displayName || user?.email || 'U').charAt(0).toUpperCase()
              )}
            </div>
            <div className="truncate">
              <p className="text-xs font-bold text-[var(--color-dark)] truncate">
                {profile?.displayName || user?.email?.split('@')[0] || 'User'}
              </p>
              <p className="text-[10px] text-[var(--color-success)] font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-success)] animate-pulse" /> Active Month
              </p>
            </div>
          </NavLink>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-full relative overflow-y-auto pb-28 md:pb-8">
        <div className="flex-1 flex flex-col w-full max-w-[1680px] mx-auto px-4 pt-1 sm:pt-4 pb-4 sm:p-6 md:p-8 xl:p-10">
          <NetworkStatusPill />
          <Outlet />
        </div>
      </main>

      {/* Mobile Floating Pill Bottom Navigation (Instagram-style Option A + Glassmorphism) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] left-3.5 right-3.5 z-30 rounded-full bg-white/65 dark:bg-neutral-900/60 backdrop-blur-2xl backdrop-saturate-150 border border-white/50 dark:border-white/15 shadow-[0_8px_32px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]"
      >
        <div className="flex items-center justify-between px-2 py-1.5 gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.name}
              to={item.path}
              aria-label={item.name}
              title={item.name}
              className={({ isActive }) =>
                cn(
                  'flex-1 flex items-center justify-center h-11 rounded-full transition-all duration-200 active:scale-95',
                  isActive
                    ? 'bg-white/75 dark:bg-white/16 text-[var(--color-dark)] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_10px_rgba(0,0,0,0.28)]'
                    : 'text-[var(--color-gray-dark)] hover:text-[var(--color-dark)]'
                )
              }
            >
              {({ isActive }) => (
                <item.icon
                  size={21}
                  strokeWidth={isActive ? 2.4 : 1.9}
                  className={cn('transition-transform', isActive && 'scale-105 text-[var(--color-primary)] dark:text-white')}
                />
              )}
            </NavLink>
          ))}
          <NavLink
            to="/profile"
            aria-label="Profile"
            title="Profile"
            className={({ isActive }) =>
              cn(
                'flex-1 flex items-center justify-center h-11 rounded-full transition-all duration-200 active:scale-95',
                isActive
                  ? 'bg-white/75 dark:bg-white/16 text-[var(--color-dark)] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_10px_rgba(0,0,0,0.28)]'
                  : 'text-[var(--color-gray-dark)] hover:text-[var(--color-dark)]'
              )
            }
          >
            {({ isActive }) =>
              showAvatar && profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt="Profile"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedAvatarUrl(profile.avatarUrl)}
                  className={cn(
                    'w-6 h-6 rounded-full object-cover border-2 transition-all',
                    isActive ? 'border-[var(--color-primary)] dark:border-white scale-105' : 'border-transparent opacity-90'
                  )}
                />
              ) : (
                <User
                  size={21}
                  strokeWidth={isActive ? 2.4 : 1.9}
                  className={cn('transition-transform', isActive && 'scale-105 text-[var(--color-primary)] dark:text-white')}
                />
              )
            }
          </NavLink>
        </div>
      </nav>

      <InstallPrompt />

      {isNative && (
        <UpdateModal
          isOpen={update.isModalOpen}
          onClose={update.dismissModal}
          currentVersion={update.currentVersion}
          latestVersion={update.latestVersion}
          releaseNotes={update.releaseNotes}
          downloadUrl={update.downloadUrl}
          isMandatory={update.isMandatory}
        />
      )}
    </div>
  );
}
