import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { useAuthStore } from '../store/useAuthStore';
import { calculateBudget } from '../features/budget/budgetEngine';
import { IconBadge } from '../components/ui/IconBadge';
import { LiveClock } from '../components/ui/LiveClock';
import { AddExpenseModal } from '../components/modals/AddExpenseModal';
import { AddMoneyModal } from '../components/modals/AddMoneyModal';
import { AddBillModal } from '../components/modals/AddBillModal';
import { AddPersonModal } from '../components/modals/AddPersonModal';
import { ReceiptModal } from '../components/modals/ReceiptModal';
import { ReceiptPickerModal } from '../components/modals/ReceiptPickerModal';
import { type Transaction } from '../features/budget/budgetEngine';
import { useCurrentDate } from '../hooks/useCurrentDate';
import { format } from 'date-fns';
import { 
  TrendingUp, 
  TrendingDown,
  ArrowRight,
  AlertTriangle,
  Scale,
  ArrowRightLeft,
  CreditCard,
  Camera,
  Receipt
} from 'lucide-react';
import { cn } from '../utils/cn';
import { getCategoryMeta } from '../utils/categoryHelpers';
import { formatCurrency as formatCurrencyUtil } from '../utils/currencyUtils';
import { captureReceipt } from '../lib/receiptStorage';

export function Dashboard() {
  const config = useStore((state) => state.config);
  const transactions = useStore((state) => state.transactions);
  const updateTransaction = useStore((state) => state.updateTransaction);
  const people = useStore((state) => state.people);
  const pendingSyncQueue = useStore((state) => state.pendingSyncQueue) || [];
  const customCategories = useStore((state) => state.customCategories);
  const customBillCategories = useStore((state) => state.customBillCategories) || [];
  const profile = useAuthStore((state) => state.profile);
  const user = useAuthStore((state) => state.user);
  
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isMoneyModalOpen, setIsMoneyModalOpen] = useState(false);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [isPersonModalOpen, setIsPersonModalOpen] = useState(false);
  const [activeReceiptTx, setActiveReceiptTx] = useState<Transaction | null>(null);
  const [pickerTx, setPickerTx] = useState<Transaction | null>(null);

  const pendingTxIds = useMemo(
    () => new Set(pendingSyncQueue.filter((q) => q.table === 'transactions').map((q) => q.id)),
    [pendingSyncQueue]
  );

  const todayDateStr = useCurrentDate();
  const stats = useMemo(() => calculateBudget(config, transactions, todayDateStr), [config, transactions, todayDateStr]);

  const currencySymbol = config.currency || '₹';
  const formatCurrency = (amount: number) => formatCurrencyUtil(amount, currencySymbol);

  // People calculations (memoized single-pass)
  const { toReceive, toGive, peopleOwingCount, userOwingCount, netPosition } = useMemo(() => {
    let receive = 0;
    let give = 0;
    let owingCount = 0;
    let userCount = 0;
    for (const p of people) {
      const bal = p.balance || 0;
      if (bal >= 0.005) {
        receive += bal;
        owingCount++;
      } else if (bal <= -0.005) {
        give += Math.abs(bal);
        userCount++;
      }
    }
    return {
      toReceive: receive,
      toGive: give,
      peopleOwingCount: owingCount,
      userOwingCount: userCount,
      netPosition: receive - give,
    };
  }, [people]);

  // Recent transactions (adaptive & memoized)
  const recentTransactions = useMemo(() => {
    return [...transactions]
      .filter((t) => {
        if (t.isBoughtForMeSettlement) return false;
        // Hide paired duplicate settlement if an accompanying expense transaction exists
        if (t.type === 'person' && t.isSettlement && t.direction === 'gave') {
          const hasPairedExpense = transactions.some(
            other => other.type === 'expense' && other.personId === t.personId && Math.abs(new Date(other.date).getTime() - new Date(t.date).getTime()) < 15000
          );
          if (hasPairedExpense) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 7);
  }, [transactions]);

  // Recent / Upcoming Bills (memoized)
  const bills = useMemo(() => {
    return transactions
      .filter((t) => t.type === 'bill')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 5);
  }, [transactions]);

  const spentPercent = stats.todaysAvailable > 0 
    ? Math.min(100, Math.round((stats.spentToday / stats.todaysAvailable) * 100))
    : stats.spentToday > 0 ? 100 : 0;

  const bufferDays = stats.baseDailyBudget >= 0.01 
    ? (Math.abs(stats.carryForward) / stats.baseDailyBudget).toFixed(1) 
    : '0';

  const paceDiff = stats.remainingDailyPace - stats.baseDailyBudget;
  const paceBoostFormatted = paceDiff >= 0 
    ? `+${formatCurrency(paceDiff)}/d` 
    : `-${formatCurrency(Math.abs(paceDiff))}/d`;

  const potentialRepaidPace = stats.daysRemaining > 0 && toReceive > 0.005 
    ? Math.max(0, (stats.moneyLeft + toReceive) / stats.daysRemaining) 
    : 0;

  const settledDailyBoost = stats.daysRemaining > 0 && toReceive > 0.005
    ? toReceive / stats.daysRemaining
    : 0;

  const potentialRepaidTodaysLeft = Math.max(0, (stats.todaysAvailable + settledDailyBoost) - stats.spentToday);

  const potentialTotalMoneyLeft = stats.moneyLeft + toReceive;
  const heroProgressPercentage = stats.incomingProgressPercentage ?? stats.progressPercentage;

  const displayName = profile?.displayName
    || user?.user_metadata?.full_name
    || user?.user_metadata?.name
    || user?.email?.split('@')[0]
    || 'User';

  return (
    <div className="flex-1 flex flex-col space-y-4 sm:space-y-5 xl:space-y-6 animate-in fade-in duration-300 pb-8 sm:pb-0 min-h-full">
      {/* Top Header */}
      <header>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-dark)] tracking-tight">Good day, {displayName} 👋</h1>
          <LiveClock />
        </div>
      </header>

      {/* Row 1: Hero & Budget Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 xl:gap-6">
        {/* Money Left Hero Card */}
        <div className="lg:col-span-4 bg-gradient-to-br from-[#1c1c1e] via-[#2c1515] to-[#991b1b] rounded-3xl p-5 sm:p-6 text-white shadow-xl relative overflow-hidden flex flex-col justify-between min-h-[160px] sm:min-h-[220px]">
          <div className="flex justify-between items-start">
            <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-widest text-red-200">
              {stats.moneyLeft < 0 ? 'Budget Deficit' : 'Total Money Left'}
            </span>
            <span className="text-[10px] sm:text-xs font-semibold text-red-200 bg-black/30 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full backdrop-blur-sm">
              {stats.daysRemaining} days left
            </span>
          </div>
          <div className="my-3 sm:my-4">
            <h2 className="text-3xl sm:text-4xl xl:text-5xl font-black tracking-tight leading-none truncate">
              {stats.moneyLeft < 0 ? `-${formatCurrency(Math.abs(stats.moneyLeft))}` : formatCurrency(stats.moneyLeft)}
            </h2>
            <p className="text-red-200 text-xs sm:text-sm mt-1 sm:mt-1.5 font-medium opacity-90 truncate">
              of {formatCurrency(stats.totalIncoming)} total budget
            </p>
            {toReceive > 0.005 && (
              <div className="mt-2 sm:mt-2.5 inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/10 border border-white/15 text-red-100 text-[10px] sm:text-xs font-semibold backdrop-blur-md shadow-sm max-w-full">
                <span className="text-amber-300 shrink-0 text-xs">⚡</span>
                <span className="leading-tight">
                  Effective: <strong className="text-white font-black">{potentialTotalMoneyLeft < 0 ? `-${formatCurrency(Math.abs(potentialTotalMoneyLeft))}` : formatCurrency(potentialTotalMoneyLeft)}</strong>{' '}
                  <span className="opacity-85 font-medium">
                    {stats.moneyLeft < 0 
                      ? `(-${formatCurrency(Math.abs(stats.moneyLeft))} + ${formatCurrency(toReceive)})`
                      : `(+${formatCurrency(toReceive)})`}
                  </span>
                </span>
              </div>
            )}
          </div>
          <div>
            <div className="flex justify-between text-[10px] sm:text-[11px] text-red-200 font-semibold mb-1 sm:mb-1.5">
              <span>Remaining Budget</span>
              <span>{heroProgressPercentage}%</span>
            </div>
            <div className="w-full bg-black/40 rounded-full h-1.5 sm:h-2 overflow-hidden backdrop-blur-sm">
              <div 
                className="bg-gradient-to-r from-red-400 to-white h-full rounded-full transition-all duration-1000" 
                style={{ width: `${heroProgressPercentage}%` }}
              />
            </div>
          </div>
        </div>

        {/* Side-by-Side Container for Today's Budget & Carry Forward on Mobile / lg:contents on Desktop */}
        <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:contents">
          {/* Today's Budget Card */}
          <div className="lg:col-span-4 rounded-3xl p-4 sm:p-6 flex flex-col justify-between min-w-0 text-white shadow-xl relative overflow-hidden bg-gradient-to-br from-[#121624] via-[#16233b] to-[#1d4ed8] min-h-[160px] sm:min-h-[220px]">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-blue-200 truncate">
                  Today's Budget
                </span>
                {stats.isOverspent && (
                  <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 bg-red-500/20 text-red-200 border border-red-400/40 backdrop-blur-sm">
                    <AlertTriangle size={10} /> Over
                  </span>
                )}
              </div>
              <div className="mt-2 sm:mt-3 min-w-0">
                <h3 className="text-xl sm:text-3xl font-black text-white leading-none truncate">
                  {formatCurrency(Math.max(0, stats.todaysAvailable - stats.spentToday))}
                </h3>
                <p className="text-blue-200/90 text-[9px] sm:text-xs font-semibold mt-1 truncate">
                  left to spend (of {formatCurrency(stats.todaysAvailable)})
                </p>
                {toReceive > 0 && (
                  <div className="mt-1.5 sm:mt-2.5 inline-flex items-center gap-1 sm:gap-1.5 px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-lg sm:rounded-xl bg-white/10 border border-white/15 text-blue-100 text-[8.5px] sm:text-[11px] font-semibold backdrop-blur-md max-w-full truncate shadow-sm">
                    <span className="text-amber-300 shrink-0 text-[10px] sm:text-xs">⚡</span>
                    <span className="truncate">
                      Effective: <strong className="text-white font-black">{formatCurrency(potentialRepaidTodaysLeft)}</strong>
                      {settledDailyBoost > 0 && (
                        <span className="opacity-80 text-[8px] sm:text-[10px] ml-1 hidden sm:inline">
                          (+{formatCurrency(settledDailyBoost)})
                        </span>
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 sm:mt-6 pt-2.5 sm:pt-4 border-t border-blue-700/40 flex items-end justify-between min-w-0">
              <div className="min-w-0">
                <p className="text-[9px] sm:text-xs font-bold text-blue-200/80 uppercase truncate">Spent today</p>
                <p className={cn(
                  "text-xs sm:text-lg font-black mt-0.5 leading-none truncate",
                  stats.isOverspent ? "text-red-300" : "text-white"
                )}>
                  {formatCurrency(stats.spentToday)}
                </p>
                <p className="text-[9px] sm:text-[10px] text-blue-200/80 mt-0.5 truncate font-medium">
                  {spentPercent}% used
                </p>
              </div>

              <div className="text-right min-w-0 pl-1 flex flex-col justify-end">
                <p className="text-[9px] sm:text-xs font-bold text-blue-200/90 truncate leading-tight">
                  Pace: <span className="font-black text-white">{formatCurrency(stats.remainingDailyPace)}</span><span className="text-[8px] sm:text-[10px] font-normal text-blue-200/70">/d</span>
                </p>
                {toReceive > 0 && (
                  <p className="text-[8px] sm:text-[10px] text-amber-200/95 mt-0.5 truncate font-semibold leading-tight">
                    ⚡ {formatCurrency(potentialRepaidPace)}/d <span className="hidden sm:inline font-normal opacity-90">effective</span>
                  </p>
                )}
                <p className="text-[8px] sm:text-[10px] text-blue-200/80 mt-0.5 truncate font-medium leading-tight">
                  Base: {formatCurrency(stats.baseDailyBudget)}
                </p>
              </div>
            </div>
          </div>

          {/* Carry Forward Card */}
          <div
            className={cn(
              "lg:col-span-4 rounded-3xl p-4 sm:p-6 flex flex-col justify-between min-w-0 text-white shadow-xl relative overflow-hidden min-h-[160px] sm:min-h-[220px]",
              stats.carryForward >= 0
                ? "bg-gradient-to-br from-[#151c17] via-[#143222] to-[#047857]"
                : "bg-gradient-to-br from-[#1c1c1e] via-[#2d1515] to-[#7f1d1d]"
            )}
          >
            <div className="relative z-10 h-full flex flex-col justify-between min-w-0">
              <div className="min-w-0">
                <div className="flex items-center justify-between min-w-0">
                  <span className={cn(
                    "text-xs sm:text-sm font-extrabold uppercase tracking-wide truncate",
                    stats.carryForward >= 0 ? "text-emerald-200" : "text-red-200"
                  )}>
                    Carry Forward
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {stats.carryForward >= 0 ? (
                      <TrendingUp size={18} className="sm:w-5 sm:h-5 text-emerald-300 shrink-0" />
                    ) : (
                      <TrendingDown size={18} className="sm:w-5 sm:h-5 text-red-300 shrink-0" />
                    )}
                  </div>
                </div>
                <div className="mt-2 sm:mt-3 min-w-0">
                  <h3 className="text-xl sm:text-3xl font-black text-white leading-none truncate">
                    {stats.carryForward >= 0 ? `+${formatCurrency(stats.carryForward)}` : `-${formatCurrency(Math.abs(stats.carryForward))}`}
                  </h3>
                  <p className={cn(
                    "text-[9px] sm:text-xs font-semibold mt-1 truncate",
                    stats.carryForward >= 0 ? "text-emerald-200/90" : "text-red-200/90"
                  )}>
                    {stats.carryForward >= 0 ? "Saved from previous days" : "Overspent from previous days"}
                  </p>
                </div>
              </div>

              {/* Symmetrical 2-Column Footer */}
              <div 
                className={cn(
                  "mt-3 sm:mt-6 pt-2.5 sm:pt-4 border-t flex items-end justify-between min-w-0",
                  stats.carryForward >= 0 ? "border-emerald-700/40" : "border-red-800/40"
                )}
              >
                <div className="min-w-0">
                  <p className={cn(
                    "text-[9px] sm:text-xs font-bold uppercase truncate",
                    stats.carryForward >= 0 ? "text-emerald-200/80" : "text-red-200/80"
                  )}>
                    Runway Cushion
                  </p>
                  <p className="text-xs sm:text-lg font-black text-white mt-0.5 leading-none truncate">
                    {stats.carryForward >= 0 ? `+${bufferDays} Days` : `-${bufferDays} Days`}
                  </p>
                  <p className={cn(
                    "text-[9px] sm:text-[10px] mt-0.5 truncate font-medium",
                    stats.carryForward >= 0 ? "text-emerald-200/80" : "text-red-200/80"
                  )}>
                    {paceDiff >= 0 ? `${paceBoostFormatted} boost` : `${paceBoostFormatted} drag`}
                  </p>
                </div>

                <div className="text-right min-w-0 pl-1 flex flex-col justify-end">
                  <p className={cn(
                    "text-[9px] sm:text-xs font-bold truncate leading-tight",
                    stats.carryForward >= 0 ? "text-emerald-200/90" : "text-red-200/90"
                  )}>
                    <span className="font-black text-white">{stats.remainingDailyPace >= stats.baseDailyBudget ? '🟢 Ahead' : '🔴 Behind'}</span>
                  </p>
                  <p className={cn(
                    "text-[8px] sm:text-[10px] mt-0.5 truncate font-medium leading-tight",
                    stats.carryForward >= 0 ? "text-emerald-200/80" : "text-red-200/80"
                  )}>
                    Base: {formatCurrency(stats.baseDailyBudget)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Lower Section Grid with Responsive Mobile/Desktop Ordering */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 xl:gap-10 pt-2 items-stretch">
        {/* 1. Quick Actions (Mobile: 1st | Desktop: Top Left Col 8) */}
        <div className="order-1 lg:order-1 lg:col-span-8 flex flex-col justify-between bg-[var(--color-bg-light)] border border-[var(--color-gray-light)] dark:border-white/10 rounded-3xl p-4 sm:p-5 shadow-sm lg:bg-transparent lg:border-none lg:p-0 lg:shadow-none">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--color-gray-dark)]">Quick Actions</h3>
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            <button 
              onClick={() => setIsExpenseModalOpen(true)}
              className="flex flex-col items-center justify-center gap-2 py-3 px-2 rounded-2xl hover:bg-[var(--color-surface-light)] transition-all group border border-transparent hover:border-[var(--color-gray-light)]"
            >
              <IconBadge iconName="ArrowUpRight" color="red" className="group-hover:scale-110 scale-95 sm:scale-100 transition-transform" />
              <span className="text-[11px] sm:text-xs font-bold text-[var(--color-dark)] text-center leading-tight">Expense</span>
            </button>
            <button 
              onClick={() => setIsMoneyModalOpen(true)}
              className="flex flex-col items-center justify-center gap-2 py-3 px-2 rounded-2xl hover:bg-[var(--color-surface-light)] transition-all group border border-transparent hover:border-[var(--color-gray-light)]"
            >
              <IconBadge iconName="ArrowDownRight" color="green" className="group-hover:scale-110 scale-95 sm:scale-100 transition-transform" />
              <span className="text-[11px] sm:text-xs font-bold text-[var(--color-dark)] text-center leading-tight">Income</span>
            </button>
            <button 
              onClick={() => setIsBillModalOpen(true)}
              className="flex flex-col items-center justify-center gap-2 py-3 px-2 rounded-2xl hover:bg-[var(--color-surface-light)] transition-all group border border-transparent hover:border-[var(--color-gray-light)]"
            >
              <IconBadge iconName="CreditCard" color="red" className="group-hover:scale-110 scale-95 sm:scale-100 transition-transform" />
              <span className="text-[11px] sm:text-xs font-bold text-[var(--color-dark)] text-center leading-tight">Pay Bill</span>
            </button>
            <button 
              onClick={() => setIsPersonModalOpen(true)}
              className="flex flex-col items-center justify-center gap-2 py-3 px-2 rounded-2xl hover:bg-[var(--color-surface-light)] transition-all group border border-transparent hover:border-[var(--color-gray-light)]"
            >
              <IconBadge iconName="UserPlus" color="blue" className="group-hover:scale-110 scale-95 sm:scale-100 transition-transform" />
              <span className="text-[11px] sm:text-xs font-bold text-[var(--color-dark)] text-center leading-tight">Person</span>
            </button>
          </div>
        </div>

        {/* 2. People Summary & Net Position (Mobile: Card Style | Desktop: Compact Open Strip) */}
        <div className="order-3 lg:order-2 lg:col-span-4 flex flex-col justify-between">
          {/* MOBILE VIEW (< lg): Card Container matching page background */}
          <div className="lg:hidden bg-[var(--color-bg-light)] border border-[var(--color-gray-light)] dark:border-white/10 rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <Scale size={16} className="text-[var(--color-primary)]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-gray-dark)]">People & Net Position</h3>
              </div>
              <Link to="/people" className="text-xs font-bold text-[var(--color-primary)] hover:underline flex items-center gap-1">
                View all <ArrowRight size={12} />
              </Link>
            </div>

            {/* Net Position (Borderless / Clean) */}
            <div className="flex items-center justify-between pt-1">
              <div className="min-w-0 flex-1 pr-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-gray-dark)] block">Net Position</span>
                <p className="text-[11px] font-semibold text-[var(--color-gray-dark)] mt-0.5 truncate">
                  {netPosition > 0 ? "Overall net positive" : netPosition < 0 ? "Overall net payable" : "Completely settled"}
                </p>
              </div>
              <span className={cn(
                "text-2xl font-black leading-none shrink-0",
                netPosition > 0 ? "text-[var(--color-success)]" : netPosition < 0 ? "text-[var(--color-primary)]" : "text-[var(--color-dark)]"
              )}>
                {netPosition > 0 ? `+${formatCurrency(netPosition)}` : netPosition < 0 ? `-${formatCurrency(Math.abs(netPosition))}` : '₹0'}
              </span>
            </div>

            {/* Side-by-Side To Receive / To Give (Clean borderless split) */}
            <div className="grid grid-cols-2 gap-4 pt-3.5 border-t border-[var(--color-gray-light)]">
              <div className="min-w-0">
                <span className="text-xs font-bold block truncate text-[var(--color-dark)]">To Receive</span>
                <span className="text-xl font-extrabold text-[var(--color-success)] leading-tight block mt-1 truncate">
                  {formatCurrency(toReceive)}
                </span>
                <p className="text-[10px] text-[var(--color-gray-dark)] font-medium truncate mt-0.5">{peopleOwingCount} owe you</p>
              </div>

              <div className="min-w-0 pl-4 border-l border-[var(--color-gray-light)]">
                <span className="text-xs font-bold block truncate text-[var(--color-dark)]">To Give</span>
                <span className="text-xl font-extrabold text-[var(--color-primary)] leading-tight block mt-1 truncate">
                  {formatCurrency(toGive)}
                </span>
                <p className="text-[10px] text-[var(--color-gray-dark)] font-medium truncate mt-0.5">You owe {userOwingCount}</p>
              </div>
            </div>
          </div>

          {/* DESKTOP VIEW (lg+): Open Strip for Horizontal Symmetry */}
          <div className="hidden lg:flex flex-col justify-between h-full">
            <div className="flex items-center justify-between w-full mb-3">
              <div className="flex items-center gap-1.5">
                <Scale size={15} className="text-[var(--color-primary)]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-gray-dark)]">People & Net Position</h3>
              </div>
              <Link to="/people" className="text-xs font-bold text-[var(--color-primary)] hover:underline flex items-center gap-1">
                View all <ArrowRight size={12} />
              </Link>
            </div>

            <div className="flex items-center justify-between py-1.5 px-0.5">
              <div className="min-w-0 pr-2">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[var(--color-gray-dark)] block">
                  Net Position
                </span>
                <div className={cn(
                  "text-xl sm:text-2xl font-black leading-tight mt-0.5",
                  netPosition > 0 ? "text-[var(--color-success)]" : netPosition < 0 ? "text-[var(--color-primary)]" : "text-[var(--color-dark)]"
                )}>
                  {netPosition > 0 ? `+${formatCurrency(netPosition)}` : netPosition < 0 ? `-${formatCurrency(Math.abs(netPosition))}` : '₹0'}
                </div>
                <p className="text-[10px] text-[var(--color-gray-dark)] font-semibold truncate mt-0.5">
                  {netPosition > 0 ? "Overall net positive" : netPosition < 0 ? "Overall net payable" : "Settled"}
                </p>
              </div>

              <div className="flex items-center gap-3 sm:gap-4 text-right shrink-0">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-gray-dark)] block">To Receive</span>
                  <span className="text-sm sm:text-base font-extrabold text-[var(--color-success)] leading-tight block">
                    {formatCurrency(toReceive)}
                  </span>
                  <span className="text-[9px] text-[var(--color-gray-dark)] font-medium">{peopleOwingCount} owe you</span>
                </div>

                <div className="h-8 w-px bg-[var(--color-gray-light)]"></div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-gray-dark)] block">To Give</span>
                  <span className="text-sm sm:text-base font-extrabold text-[var(--color-primary)] leading-tight block">
                    {formatCurrency(toGive)}
                  </span>
                  <span className="text-[9px] text-[var(--color-gray-dark)] font-medium">You owe {userOwingCount}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Recent Transactions (Mobile: 2nd [above People] | Desktop: Bottom Left Col 8) */}
        <div className="order-2 lg:order-3 lg:col-span-8 flex flex-col min-h-[260px] lg:min-h-[300px] bg-[var(--color-bg-light)] border border-[var(--color-gray-light)] dark:border-white/10 rounded-3xl p-4 sm:p-5 shadow-sm lg:bg-transparent lg:border-none lg:p-0 lg:shadow-none">
          <div className="flex items-center justify-between w-full pb-3 border-b border-[var(--color-gray-light)] mb-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-gray-dark)]">Recent Transactions</h3>
            <Link to="/transactions" className="text-xs font-bold text-[var(--color-primary)] hover:underline flex items-center gap-1">
              View All ({transactions.length}) <ArrowRight size={12} />
            </Link>
          </div>

          <div className="divide-y divide-[var(--color-gray-light)] flex-1 flex flex-col">
            {recentTransactions.map((t) => {
              const meta = getCategoryMeta(t.type, t.category, customCategories, customBillCategories);
              const isIncome = t.type === 'income' || (t.type === 'person' && t.direction === 'took' && t.isSettlement);

              return (
                <div key={t.id} className="py-3 flex items-center justify-between hover:bg-[var(--color-surface-light)] px-2 -mx-2 rounded-xl transition-colors gap-2">
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <IconBadge 
                      iconName={meta.icon} 
                      color={meta.color} 
                      className="scale-95 sm:scale-100 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-[var(--color-dark)] leading-tight truncate">
                          {t.reason || t.category || t.type}
                        </p>
                        {t.receiptId ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPickerTx(t);
                            }}
                            className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#FF453A]/15 text-[#FF453A] hover:bg-[#FF453A]/25 transition-colors cursor-pointer shrink-0"
                            title="Receipt attached • Tap options"
                          >
                            <Receipt size={12} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPickerTx(t);
                            }}
                            className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[var(--color-surface-light)] hover:bg-[var(--color-primary)]/10 text-[var(--color-gray-dark)] hover:text-[var(--color-primary)] transition-colors cursor-pointer shrink-0"
                            title="Attach receipt"
                          >
                            <Camera size={12} />
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] sm:text-xs text-[var(--color-gray-dark)] flex items-center gap-1 mt-0.5 truncate">
                        <span className="capitalize font-semibold text-[var(--color-dark)] shrink-0">
                          {t.personName ? t.personName : (t.category || t.type)}
                        </span>
                        <span>•</span>
                        <span className="shrink-0">{format(new Date(t.date), 'd MMM, h:mm a')}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {pendingTxIds.has(t.id) && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] font-bold text-amber-500 bg-amber-500/10 border border-amber-500/25 px-1.5 py-0.5 rounded-md">
                        <span>🕒</span>
                        <span className="hidden sm:inline">Pending Sync</span>
                      </span>
                    )}
                    <span className={cn(
                      'text-sm sm:text-base font-extrabold shrink-0',
                      isIncome ? 'text-[var(--color-success)]' : 'text-[var(--color-primary)]'
                    )}>
                      {isIncome ? '+' : '−'}{formatCurrency(t.amount)}
                    </span>
                  </div>
                </div>
              );
            })}

            {recentTransactions.length === 0 && (
              <div className="flex-1 flex flex-col items-center justify-center py-8 sm:py-12 text-[var(--color-gray-dark)] my-auto">
                <div className="w-12 h-12 rounded-2xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] flex items-center justify-center mb-2.5 text-[var(--color-gray-dark)] opacity-70">
                  <ArrowRightLeft size={20} />
                </div>
                <p className="font-bold text-xs sm:text-sm text-[var(--color-dark)]">No transactions yet</p>
                <p className="text-[11px] text-[var(--color-gray-dark)] mt-1 max-w-xs text-center">Add your daily expenses or income to track your cash flow.</p>
              </div>
            )}
          </div>
        </div>

        {/* 4. Recent Bills Paid (Mobile: 4th | Desktop: Bottom Right Col 4) */}
        <div className="order-4 lg:order-4 lg:col-span-4 flex flex-col justify-between min-h-[160px] lg:min-h-[190px] bg-[var(--color-bg-light)] border border-[var(--color-gray-light)] dark:border-white/10 rounded-3xl p-4 sm:p-5 shadow-sm lg:bg-transparent lg:border-none lg:p-0 lg:shadow-none">
          <div className="flex items-center justify-between w-full pb-3 border-b border-[var(--color-gray-light)] mb-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-gray-dark)]">Recent Bills Paid</h3>
            <button onClick={() => setIsBillModalOpen(true)} className="text-xs font-bold text-[var(--color-primary)] hover:underline flex items-center gap-1">
              + Add Bill
            </button>
          </div>
          <div className="space-y-1 mt-1 flex-1 flex flex-col">
            {bills.length > 0 ? (
              bills.map(b => (
                <div key={b.id} className="flex items-center justify-between p-2 rounded-xl hover:bg-[var(--color-surface-light)] transition-colors">
                  <div className="flex items-center gap-2.5">
                    <IconBadge iconName="CreditCard" color="red" size="sm" className="scale-90 sm:scale-100" />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-[11px] sm:text-xs font-bold text-[var(--color-dark)] leading-tight">{b.category || 'Bill'}</p>
                        {b.receiptId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveReceiptTx(b);
                            }}
                            className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#FF453A]/10 hover:bg-[#FF453A]/20 text-[#FF453A] text-[9px] font-bold transition-colors cursor-pointer shrink-0"
                            title="View attached bill receipt"
                          >
                            <span>🧾</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[9px] sm:text-[10px] text-[var(--color-gray-dark)] mt-0.5">{format(new Date(b.date), 'dd MMM yyyy')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {pendingTxIds.has(b.id) && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-500 bg-amber-500/10 border border-amber-500/25 px-1 py-0.5 rounded">
                        <span>🕒</span>
                      </span>
                    )}
                    <span className="text-xs font-extrabold text-[var(--color-primary)]">{formatCurrency(b.amount)}</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center py-4 sm:py-6 text-[var(--color-gray-dark)] my-auto">
                <div className="w-10 h-10 rounded-xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] flex items-center justify-center mb-2 text-[var(--color-gray-dark)] opacity-70">
                  <CreditCard size={18} />
                </div>
                <p className="text-[11px] sm:text-xs font-bold text-[var(--color-dark)]">No bills recorded</p>
                <p className="text-[9px] sm:text-[10px] mt-0.5 text-center text-[var(--color-gray-dark)]">Record fixed payments like Rent or Credit Card.</p>
              </div>
            )}
          </div>
        </div>
      </div>

    {/* Modals */}
      <AddExpenseModal 
        isOpen={isExpenseModalOpen} 
        onClose={() => setIsExpenseModalOpen(false)} 
      />
      <AddMoneyModal
        isOpen={isMoneyModalOpen}
        onClose={() => setIsMoneyModalOpen(false)}
      />
      <AddBillModal
        isOpen={isBillModalOpen}
        onClose={() => setIsBillModalOpen(false)}
      />
      <AddPersonModal
        isOpen={isPersonModalOpen}
        onClose={() => setIsPersonModalOpen(false)}
      />
      <ReceiptModal
        isOpen={Boolean(activeReceiptTx?.receiptId)}
        onClose={() => setActiveReceiptTx(null)}
        receiptId={activeReceiptTx?.receiptId}
        title={activeReceiptTx?.reason || activeReceiptTx?.category || 'Receipt'}
        amount={activeReceiptTx?.amount}
        currency={currencySymbol}
        date={activeReceiptTx ? format(new Date(activeReceiptTx.date), 'd MMM yyyy, h:mm a') : undefined}
        category={activeReceiptTx?.category}
      />

      <ReceiptPickerModal
        isOpen={!!pickerTx}
        onClose={() => setPickerTx(null)}
        title={pickerTx?.reason || pickerTx?.category || 'Transaction'}
        hasExistingReceipt={!!pickerTx?.receiptId}
        onSelectCamera={async () => {
          if (!pickerTx) return;
          const captured = await captureReceipt('camera');
          if (captured) {
            updateTransaction(pickerTx.id, { receiptId: captured });
          }
        }}
        onSelectGallery={async () => {
          if (!pickerTx) return;
          const captured = await captureReceipt('photos');
          if (captured) {
            updateTransaction(pickerTx.id, { receiptId: captured });
          }
        }}
        onView={() => {
          if (pickerTx) setActiveReceiptTx(pickerTx);
        }}
        onDelete={() => {
          if (pickerTx) {
            updateTransaction(pickerTx.id, { receiptId: undefined });
          }
        }}
      />
    </div>
  );
}
