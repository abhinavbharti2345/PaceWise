import { useEffect } from 'react';
import { useStore, getBudgetDatesForDate } from '../store/useStore';
import { startOfDay, addDays } from 'date-fns';

/**
 * Computes the next budget cycle start and end dates when `now` has passed `oldEndDate`.
 * - If `oldEndDate` ended mid-month within the current calendar month (e.g. 14th),
 *   rolls over to `oldEnd + 1 day` (15th) through the last day of the current month.
 * - Otherwise (month-end or skipped month), rolls into the full current calendar month.
 */
export function computeNextRolloverDates(oldEndDate: string, now: Date = new Date()): { start: string; end: string } {
  const fullMonth = getBudgetDatesForDate(now);
  const parsedOldEnd = new Date(oldEndDate);
  if (Number.isNaN(parsedOldEnd.getTime())) {
    return fullMonth;
  }

  const nextDay = startOfDay(addDays(startOfDay(parsedOldEnd), 1));
  const sameYearAndMonth =
    nextDay.getFullYear() === now.getFullYear() &&
    nextDay.getMonth() === now.getMonth();

  if (sameYearAndMonth && nextDay.getDate() > 1) {
    return {
      start: nextDay.toISOString(),
      end: fullMonth.end,
    };
  }

  return fullMonth;
}

export function useMonthRollover() {
  const { config, updateConfig, isHydrated } = useStore();

  useEffect(() => {
    // Wait until store is hydrated from Supabase to avoid overwriting with defaults prematurely
    if (!isHydrated || !config.endDate) return;

    const checkRollover = () => {
      const now = new Date();
      const todayStart = startOfDay(now).getTime();
      const endOfBudget = startOfDay(new Date(config.endDate)).getTime();

      if (todayStart > endOfBudget) {
        // Automatically roll over to the remainder of the month (if mid-month) or full next month,
        // resetting totalMoney to 0 so updateConfig's Rollover transaction carries the exact ending balance.
        const newDates = computeNextRolloverDates(config.endDate, now);
        updateConfig({
          totalMoney: 0,
          startDate: newDates.start,
          endDate: newDates.end,
        });
        console.log('[PaceWise] Automatically rolled over to new budget period', newDates);
      }
    };

    // Check immediately on mount or when dependencies change
    checkRollover();

    // Set an interval to check periodically (e.g. every hour) just in case the app is left open indefinitely
    const intervalId = setInterval(checkRollover, 60 * 60 * 1000);

    return () => clearInterval(intervalId);
  }, [config.endDate, isHydrated, updateConfig]);
}
