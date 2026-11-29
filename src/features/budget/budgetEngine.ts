import { differenceInDays, startOfDay, addDays } from 'date-fns';

export type TransactionType = 'expense' | 'income' | 'bill' | 'person';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  date: string; // ISO string
  category?: string;
  reason?: string;
  source?: string; // For income: 'parents' | 'salary' | 'scholarship' | 'other'
  personId?: string;
  personName?: string;
  direction?: 'gave' | 'took' | 'bought_for_me' | 'offset_debt'; // 'gave' = lent money (they owe), 'took' = borrowed money (I owe), 'bought_for_me' = they bought for me (I owe), 'offset_debt' = settled via debt reduction
  isSettlement?: boolean;
  isBoughtForMeSettlement?: boolean;
  paymentMethod?: string;
  note?: string;
  status?: 'settled' | 'unsettled';
  receiptId?: string;
}

export interface BudgetConfig {
  totalMoney: number;
  startDate: string; // ISO string
  endDate: string; // ISO string
  currency?: string;
  theme?: 'light' | 'dark' | 'system';
}

export interface DailyBudgetStat {
  dayIndex: number;
  date: string; // ISO string for the day
  actualRemaining: number;
  idealRemaining: number;
  discretionarySpent: number;
  cumulativeDiscretionarySpent: number;
  cumulativeIdealSpent: number;
  isFuture: boolean;
}

export interface BudgetStats {
  baseDailyBudget: number;
  remainingDailyPace: number;
  carryForward: number;
  todaysAvailable: number;
  spentToday: number;
  moneyLeft: number;
  daysRemaining: number;
  totalDays: number;
  daysPassed: number;
  effectiveTotalBudget: number;
  totalIncoming: number;
  totalAddedMoney: number;
  totalBills: number;
  isOverspent: boolean;
  progressPercentage: number;
  incomingProgressPercentage: number;
  totalDiscretionarySpent: number;
  zeroSpendDays: number;
  dailyStats: DailyBudgetStat[];
}

export function calculateBudget(
  config: BudgetConfig,
  transactions: Transaction[],
  currentDateStr: string
): BudgetStats {
  const safeTotalMoney = Number.isFinite(config.totalMoney) ? Math.max(0, config.totalMoney) : 0;
  const rawStart = new Date(config.startDate);
  const rawEnd = new Date(config.endDate);
  const rawToday = new Date(currentDateStr);
  const start = startOfDay(Number.isNaN(rawStart.getTime()) ? new Date() : rawStart);
  const end = startOfDay(Number.isNaN(rawEnd.getTime()) ? start : rawEnd);
  const today = startOfDay(Number.isNaN(rawToday.getTime()) ? new Date() : rawToday);

  const totalDays = Math.max(1, differenceInDays(end, start) + 1); // Inclusive of start and end day
  
  // Cap daysPassed at totalDays, and ensure it's at least 0
  let daysPassed = differenceInDays(today, start);
  if (daysPassed < 0) daysPassed = 0;
  if (daysPassed > totalDays) daysPassed = totalDays;

  const daysRemaining = Math.max(1, totalDays - daysPassed);

  let totalAddedMoney = 0;
  let totalBills = 0;
  let normalExpensesUpToYesterday = 0;
  let spentToday = 0;
  
  let netPersonCashFlowUpToYesterday = 0;
  let netPersonCashFlowToday = 0;

  const discretionarySpendByDate: Record<string, number> = {};
  const netPersonCashFlowByDate: Record<string, number> = {};

  for (const t of transactions) {
    if (!Number.isFinite(t.amount) || t.amount < 0) continue;
    const parsedDate = new Date(t.date);
    if (Number.isNaN(parsedDate.getTime())) continue;
    const tDate = startOfDay(parsedDate);
    
    // Ignore transactions that occurred before the current budget period start date
    // OR after the current budget period end date.
    if (tDate.getTime() < start.getTime() || tDate.getTime() > end.getTime()) {
      continue;
    }

    const isToday = tDate.getTime() === today.getTime();
    const isBeforeToday = tDate.getTime() < today.getTime();
    const dateKey = tDate.getTime().toString();

    if (t.type === 'income') {
      totalAddedMoney += t.amount;
    } else if (t.type === 'bill') {
      totalBills += t.amount;
    } else if (t.type === 'expense') {
      if (isBeforeToday || isToday) {
        discretionarySpendByDate[dateKey] = (discretionarySpendByDate[dateKey] || 0) + t.amount;
      }
      
      if (isBeforeToday) {
        normalExpensesUpToYesterday += t.amount;
      } else if (isToday) {
        spentToday += t.amount;
      }
    } else if (t.type === 'person') {
      // 'bought_for_me' and 'offset_debt' transactions do not represent direct wallet cash flow when created or settled.
      // Settlements for 'bought_for_me' items log an 'expense' transaction which already deducts from budget/money.
      const isPairedBoughtSettlement = t.isSettlement && t.direction === 'gave' && transactions.some(
        other => other.type === 'expense' && other.personId === t.personId && Math.abs(new Date(other.date).getTime() - new Date(t.date).getTime()) < 15000
      );

      if (t.direction === 'bought_for_me' || t.direction === 'offset_debt' || t.isBoughtForMeSettlement || isPairedBoughtSettlement) {
        continue;
      }

      // All other person transactions are treated strictly as cash flow, not discretionary expenses.
      // direction === 'gave': User lent money or paid a loan settlement (Cash OUT).
      // direction === 'took': User borrowed money or received a loan settlement (Cash IN).
      const flow = t.direction === 'took' ? t.amount : -t.amount;
      
      if (isBeforeToday || isToday) {
        netPersonCashFlowByDate[dateKey] = (netPersonCashFlowByDate[dateKey] || 0) + flow;
      }

      if (isBeforeToday) {
        netPersonCashFlowUpToYesterday += flow;
      } else if (isToday) {
        netPersonCashFlowToday += flow;
      }
    }
  }

  const totalNetPersonCashFlow = netPersonCashFlowUpToYesterday + netPersonCashFlowToday;

  // 1. Effective Total Budget & Total Incoming Funds
  const totalIncoming = safeTotalMoney + totalAddedMoney;
  const effectiveTotalBudget = totalIncoming - totalBills + totalNetPersonCashFlow;

  // 2. Daily Base Distribution
  // Starting base incorporates total initial money + total income across the full month.
  // Mid-month bills and person cashflows (loans/borrowing) adjust only the remaining days from their occurrence date onward,
  // preventing retroactive drops in past carry-forward savings.
  const initialBase = totalDays > 0 ? (safeTotalMoney + totalAddedMoney) / totalDays : 0;
  const dailyBase: number[] = Array.from({ length: totalDays }, () => initialBase);

  for (const t of transactions) {
    if (!Number.isFinite(t.amount) || t.amount < 0) continue;
    const parsedDate = new Date(t.date);
    if (Number.isNaN(parsedDate.getTime())) continue;
    const tDate = startOfDay(parsedDate);
    if (tDate.getTime() < start.getTime() || tDate.getTime() > end.getTime()) {
      continue;
    }

    let dayIdx = differenceInDays(tDate, start);
    if (dayIdx < 0) dayIdx = 0;
    if (dayIdx >= totalDays) dayIdx = totalDays - 1;

    const remainingDays = totalDays - dayIdx;
    if (remainingDays <= 0) continue;

    if (t.type === 'bill') {
      const deltaPerDay = -t.amount / remainingDays;
      for (let j = dayIdx; j < totalDays; j++) {
        dailyBase[j] += deltaPerDay;
      }
    } else if (t.type === 'person') {
      const isPairedBoughtSettlement = t.isSettlement && t.direction === 'gave' && transactions.some(
        other => other.type === 'expense' && other.personId === t.personId && Math.abs(new Date(other.date).getTime() - new Date(t.date).getTime()) < 15000
      );

      if (t.direction === 'bought_for_me' || t.direction === 'offset_debt' || t.isBoughtForMeSettlement || isPairedBoughtSettlement) {
        continue;
      }
      const flow = t.direction === 'took' ? t.amount : -t.amount;
      const deltaPerDay = flow / remainingDays;
      for (let j = dayIdx; j < totalDays; j++) {
        dailyBase[j] += deltaPerDay;
      }
    }
  }

  // Current day index
  const todayDayIdx = Math.min(daysPassed, totalDays - 1);
  const baseDailyBudget = totalDays > 0 ? (dailyBase[todayDayIdx] ?? 0) : 0;

  // 3. Carry Forward
  // Sum daily allowances earned up to yesterday, then subtract discretionary expenses up to yesterday
  let totalAllowanceUpToYesterday = 0;
  for (let j = 0; j < daysPassed; j++) {
    totalAllowanceUpToYesterday += dailyBase[j] ?? 0;
  }
  const carryForward = totalAllowanceUpToYesterday - normalExpensesUpToYesterday;

  // 4. Today's Available
  const todaysAvailable = baseDailyBudget + carryForward;

  // 5. Money Left (Actual Cash)
  const moneyLeft = effectiveTotalBudget - normalExpensesUpToYesterday - spentToday;

  const isOverspent = spentToday > todaysAvailable;

  // 6. Progress Percentage
  // Using effectiveTotalBudget (the planned budget pool) to calculate progress.
  let progressPercentage = 0;
  if (effectiveTotalBudget > 0) {
    progressPercentage = Math.round((moneyLeft / effectiveTotalBudget) * 100);
    progressPercentage = Math.max(0, Math.min(100, progressPercentage));
  } else if (effectiveTotalBudget === 0 && moneyLeft === 0) {
    progressPercentage = 0; // If they have absolutely nothing, they have 0% left
  }

  // Hero card progress bar percentage against total incoming funds
  const incomingProgressPercentage =
    totalIncoming > 0 ? Math.max(0, Math.min(100, Math.round((moneyLeft / totalIncoming) * 100))) : 0;

  // 7. Discretionary Specifics
  const totalDiscretionarySpent = normalExpensesUpToYesterday + spentToday;
  
  // Calculate zero spend days (total days up to today - days with discretionary spend)
  const daysUpToToday = daysPassed + 1;
  const activeSpendDays = Object.keys(discretionarySpendByDate).length;
  const zeroSpendDays = Math.max(0, daysUpToToday - activeSpendDays);

  const dailyStats: DailyBudgetStat[] = [];
  let cumulativeDiscretionarySpent = 0;
  let cumulativeIdealSpent = 0;

  for (let i = 0; i < totalDays; i++) {
    const d = addDays(start, i);
    const dateKey = d.getTime().toString();
    const daySpent = discretionarySpendByDate[dateKey] || 0;
    
    const isFuture = d.getTime() > today.getTime();
    
    if (!isFuture) {
      cumulativeDiscretionarySpent += daySpent;
    }
    
    cumulativeIdealSpent += dailyBase[i] ?? 0;
    const idealRemaining = effectiveTotalBudget - cumulativeIdealSpent;
    const actualRemaining = isFuture ? 0 : effectiveTotalBudget - cumulativeDiscretionarySpent;

    dailyStats.push({
      dayIndex: i + 1,
      date: d.toISOString(),
      actualRemaining: isFuture ? 0 : actualRemaining,
      idealRemaining,
      discretionarySpent: daySpent,
      cumulativeDiscretionarySpent,
      cumulativeIdealSpent,
      isFuture
    });
  }

  // 8. Remaining Daily Pace (Dynamic pace based on money left and remaining days)
  const remainingDailyPace = daysRemaining > 0 ? Math.max(0, moneyLeft / daysRemaining) : 0;

  return {
    baseDailyBudget,
    remainingDailyPace,
    carryForward,
    todaysAvailable,
    spentToday,
    moneyLeft,
    daysRemaining,
    totalDays,
    daysPassed,
    effectiveTotalBudget,
    totalIncoming,
    totalAddedMoney,
    totalBills,
    isOverspent,
    progressPercentage,
    incomingProgressPercentage,
    totalDiscretionarySpent,
    zeroSpendDays,
    dailyStats,
  };
}
