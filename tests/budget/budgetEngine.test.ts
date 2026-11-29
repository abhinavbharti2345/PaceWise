import { describe, it, expect } from 'vitest';
import { calculateBudget, BudgetConfig, Transaction } from '../../src/features/budget/budgetEngine';

describe('budgetEngine', () => {
  it('calculates properly for the PRD example: 6000 starting, 30 days, spend 100 on day 1, no spend day 2, 1000 bill on day 3', () => {
    const config: BudgetConfig = {
      totalMoney: 6000,
      startDate: '2026-08-01',
      endDate: '2026-08-30'
    };

    // Day 1
    const t1: Transaction = { id: '1', type: 'expense', amount: 100, date: '2026-08-01' };
    const day1Stats = calculateBudget(config, [t1], '2026-08-01');
    
    expect(day1Stats.baseDailyBudget).toBe(200);
    expect(day1Stats.carryForward).toBe(0);
    expect(day1Stats.todaysAvailable).toBe(200);
    expect(day1Stats.moneyLeft).toBe(5900);

    // Day 2
    const day2Stats = calculateBudget(config, [t1], '2026-08-02');
    expect(day2Stats.carryForward).toBe(100);
    expect(day2Stats.todaysAvailable).toBe(300);
    expect(day2Stats.moneyLeft).toBe(5900);

    // Day 4 (Day 3 a bill is paid, forward-looking over remaining 28 days)
    const t2: Transaction = { id: '2', type: 'bill', amount: 1000, date: '2026-08-03' };
    const day4Stats = calculateBudget(config, [t1, t2], '2026-08-04');
    
    // Day 3 bill of 1000 has 28 remaining days (Aug 3..30) -> -35.71/day
    // Base daily from Aug 3 onward = 200 - 35.714 = 164.29
    // Carry forward = Day 1 saved (100) + Day 2 saved (200) + Day 3 saved (164.29) = 464.29
    expect(day4Stats.baseDailyBudget).toBeCloseTo(164.29, 1);
    expect(day4Stats.carryForward).toBeCloseTo(464.29, 1);
    expect(day4Stats.todaysAvailable).toBeCloseTo(628.57, 1);
    expect(day4Stats.moneyLeft).toBe(4900);
  });

  it('preserves past carry-forward when a bill is paid mid-month (no retroactive penalty)', () => {
    const config: BudgetConfig = {
      totalMoney: 3000,
      startDate: '2026-08-01',
      endDate: '2026-08-30'
    };

    // Day 1..10 no spending -> saved 10 days * 100 = 1000 carry forward into Day 11
    const day11BeforeBill = calculateBudget(config, [], '2026-08-11');
    expect(day11BeforeBill.carryForward).toBe(1000);
    expect(day11BeforeBill.baseDailyBudget).toBe(100);
    expect(day11BeforeBill.todaysAvailable).toBe(1100);

    // Pay bill of 200 on Day 11 (20 days remaining: Day 11..30)
    const billTx: Transaction = { id: 'b1', type: 'bill', amount: 200, date: '2026-08-11' };
    const day11AfterBill = calculateBudget(config, [billTx], '2026-08-11');

    // Past 10 days carry forward must remain exactly 1000!
    expect(day11AfterBill.carryForward).toBe(1000);
    // Base for remaining 20 days drops by 200 / 20 = 10 -> new base = 90
    expect(day11AfterBill.baseDailyBudget).toBe(90);
    // Today's available = 90 + 1000 = 1090 (drops by only 10, not penalized for past 10 days!)
    expect(day11AfterBill.todaysAvailable).toBe(1090);
    // Money left drops by the exact 200
    expect(day11AfterBill.moneyLeft).toBe(2800);
  });

  describe('Progress Percentage Calculations (Bug Repro)', () => {
    it('calculates 100% when budget is full (5000 budget, 5000 remaining)', () => {
      const config = { totalMoney: 5000, startDate: '2026-08-01', endDate: '2026-08-31' };
      const stats = calculateBudget(config, [], '2026-08-01');
      expect(stats.effectiveTotalBudget).toBe(5000);
      expect(stats.moneyLeft).toBe(5000);
      expect(stats.progressPercentage).toBe(100);
    });

    it('calculates 50% when half budget remains (5000 budget, 2500 remaining)', () => {
      const config = { totalMoney: 5000, startDate: '2026-08-01', endDate: '2026-08-31' };
      const transactions: Transaction[] = [{ id: '1', type: 'expense', amount: 2500, date: '2026-08-01' }];
      const stats = calculateBudget(config, transactions, '2026-08-01');
      expect(stats.moneyLeft).toBe(2500);
      expect(stats.progressPercentage).toBe(50);
    });

    it('calculates 0% when 0 remaining (5000 budget, 0 remaining)', () => {
      const config = { totalMoney: 5000, startDate: '2026-08-01', endDate: '2026-08-31' };
      const transactions: Transaction[] = [{ id: '1', type: 'expense', amount: 5000, date: '2026-08-01' }];
      const stats = calculateBudget(config, transactions, '2026-08-01');
      expect(stats.moneyLeft).toBe(0);
      expect(stats.progressPercentage).toBe(0);
    });
  });

  describe('dailyStats generation', () => {
    it('generates a correct array of daily stats for the budget period', () => {
      const config = { totalMoney: 300, startDate: '2026-08-01', endDate: '2026-08-03' };
      const transactions: Transaction[] = [
        { id: '1', type: 'expense', amount: 50, date: '2026-08-01' },
        { id: '2', type: 'expense', amount: 20, date: '2026-08-02' }
      ];
      const stats = calculateBudget(config, transactions, '2026-08-02');
      
      expect(stats.dailyStats.length).toBe(3); // 3 days total
      
      // Day 1
      expect(stats.dailyStats[0].dayIndex).toBe(1);
      expect(stats.dailyStats[0].isFuture).toBe(false);
      expect(stats.dailyStats[0].discretionarySpent).toBe(50);
      expect(stats.dailyStats[0].cumulativeDiscretionarySpent).toBe(50);
      expect(stats.dailyStats[0].cumulativeIdealSpent).toBe(100);
      expect(stats.dailyStats[0].idealRemaining).toBe(200);
      expect(stats.dailyStats[0].actualRemaining).toBe(250);

      // Day 2 (Today)
      expect(stats.dailyStats[1].dayIndex).toBe(2);
      expect(stats.dailyStats[1].isFuture).toBe(false);
      expect(stats.dailyStats[1].discretionarySpent).toBe(20);
      expect(stats.dailyStats[1].cumulativeDiscretionarySpent).toBe(70);
      expect(stats.dailyStats[1].cumulativeIdealSpent).toBe(200);
      expect(stats.dailyStats[1].idealRemaining).toBe(100);
      expect(stats.dailyStats[1].actualRemaining).toBe(230);
    });
  });

  describe('Person Transactions & Settlements Cash Flow', () => {
    const config: BudgetConfig = {
      totalMoney: 5000,
      startDate: '2026-08-01',
      endDate: '2026-08-30'
    };

    it('Scenario 1: Lend ₹50 today - adjusts effectiveTotalBudget and daily pace, NOT spentToday', () => {
      const t1: Transaction = { id: 't1', type: 'person', direction: 'gave', amount: 50, date: '2026-08-01', personId: 'p1' };
      const stats = calculateBudget(config, [t1], '2026-08-01');

      // Effective total = 5000 - 50 = 4950. Base daily = 4950 / 30 = 165
      expect(stats.effectiveTotalBudget).toBe(4950);
      expect(stats.moneyLeft).toBe(4950);
      expect(stats.todaysAvailable).toBe(165);
      
      // Spent today (discretionary) MUST remain 0!
      expect(stats.spentToday).toBe(0);
      expect(stats.totalDiscretionarySpent).toBe(0);
    });

    it('Scenario 2: Borrow ₹50 today - increases effectiveTotalBudget and daily pace, NOT spentToday', () => {
      const t1: Transaction = { id: 't1', type: 'person', direction: 'took', amount: 50, date: '2026-08-01', personId: 'p1' };
      const stats = calculateBudget(config, [t1], '2026-08-01');

      // Effective total = 5000 + 50 = 5050. Base daily = 5050 / 30 = 168.33
      expect(stats.effectiveTotalBudget).toBe(5050);
      expect(stats.moneyLeft).toBe(5050);
      expect(stats.todaysAvailable).toBeCloseTo(168.33, 1);
      
      expect(stats.spentToday).toBe(0);
    });

    it('Scenario 3 & 4: Lend ₹50 -> settle ₹50 (perfect reversal)', () => {
      const t1: Transaction = { id: 't1', type: 'person', direction: 'gave', amount: 50, date: '2026-08-01', personId: 'p1' }; // Lend
      const t2: Transaction = { id: 't2', type: 'person', direction: 'took', amount: 50, date: '2026-08-02', personId: 'p1', isSettlement: true }; // Repay
      
      const stats = calculateBudget(config, [t1, t2], '2026-08-02');

      expect(stats.effectiveTotalBudget).toBe(5000);
      expect(stats.moneyLeft).toBe(5000); // Perfectly restored
      
      // Day 1 base was 165 (5000/30 - 50/30).
      // On Day 2, +50 repayment on Day 2 (29 days remaining) adds +50/29 = +1.72/day.
      // Day 2 Base = 165 + 1.72 = 166.72.
      // Todays Available = Day 1 saved (165) + Day 2 base (166.72) = 331.72.
      expect(stats.todaysAvailable).toBeCloseTo(331.72, 1);
      
      expect(stats.spentToday).toBe(0);
      expect(stats.totalDiscretionarySpent).toBe(0);
    });

    it('Scenario 5: Mid-month lending preserves past carry-forward (no retroactive penalty)', () => {
      // Day 1..15 no spending: 15 days * (5000 / 30) = 2500 carry forward into Day 16
      const day16BeforeLoan = calculateBudget(config, [], '2026-08-16');
      expect(day16BeforeLoan.carryForward).toBeCloseTo(2500, 1);

      // User lends 994 to friends on Day 16 (15 days remaining: Day 16..30)
      const loanTx: Transaction = { id: 'l1', type: 'person', direction: 'gave', amount: 994, date: '2026-08-16', personId: 'p1' };
      const day16AfterLoan = calculateBudget(config, [loanTx], '2026-08-16');

      // Past 15 days carry forward must remain 2500!
      expect(day16AfterLoan.carryForward).toBeCloseTo(2500, 1);
      // Effective total budget drops by 994
      expect(day16AfterLoan.effectiveTotalBudget).toBe(4006);
      expect(day16AfterLoan.moneyLeft).toBe(4006);
      // Base for remaining 15 days drops by 994 / 15 = 66.27 -> 166.67 - 66.27 = 100.40
      expect(day16AfterLoan.baseDailyBudget).toBeCloseTo(100.40, 1);
      // Today's available is 2500 + 100.40 = 2600.40 (not 0!)
      expect(day16AfterLoan.todaysAvailable).toBeCloseTo(2600.40, 1);
    });

    it('Scenario 9: Previous-month IOU transactions (ignored from current budget)', () => {
      const t1: Transaction = { id: 't1', type: 'person', direction: 'gave', amount: 500, date: '2026-07-15', personId: 'p1' }; // Previous month lend
      const stats = calculateBudget(config, [t1], '2026-08-01');

      // The transaction falls outside [Aug 1, Aug 30], so it must be ignored
      expect(stats.effectiveTotalBudget).toBe(5000);
      expect(stats.moneyLeft).toBe(5000);
      expect(stats.todaysAvailable).toBeCloseTo(166.66, 1);
    });

    it('Scenario 10: Current-day IOU settlement of previous month debt (forward-looking)', () => {
      const t1: Transaction = { id: 't1', type: 'person', direction: 'gave', amount: 500, date: '2026-07-15', personId: 'p1' }; // Previous month lend
      const t2: Transaction = { id: 't2', type: 'person', direction: 'took', amount: 500, date: '2026-08-05', personId: 'p1', isSettlement: true }; // Settle today
      
      // We evaluate on August 5 (Day 5, daysPassed = 4, 26 days remaining: Days 5 to 30)
      const stats = calculateBudget(config, [t1, t2], '2026-08-05');

      // Only the August transaction (t2) is processed.
      // Received settlement = Cash Inflow = +500
      expect(stats.effectiveTotalBudget).toBe(5500);
      expect(stats.moneyLeft).toBe(5500);
      
      // Base daily for days 1..4 = 5000 / 30 = 166.67.
      // Allowance up to yesterday (daysPassed 4) = 4 * 166.67 = 666.67
      // For Day 5..30, base is 166.67 + (500 / 26) = 185.90.
      // Todays Available = 666.67 + 185.90 = 852.56
      expect(stats.todaysAvailable).toBeCloseTo(852.56, 1);
    });
  });

  describe('Total Incoming & Incoming Progress Percentage', () => {
    it('sets totalIncoming equal to safeTotalMoney + totalAddedMoney', () => {
      const config: BudgetConfig = {
        totalMoney: 5000,
        startDate: '2026-08-01',
        endDate: '2026-08-30'
      };
      const transactions: Transaction[] = [
        { id: 'i1', type: 'income', amount: 1200, date: '2026-08-02' },
        { id: 'i2', type: 'income', amount: 300, date: '2026-08-10' },
        { id: 'i-outside', type: 'income', amount: 999, date: '2026-07-31' }
      ];

      const stats = calculateBudget(config, transactions, '2026-08-10');
      expect(stats.totalAddedMoney).toBe(1500);
      expect(stats.totalIncoming).toBe(6500);

      // Negative totalMoney is sanitized to 0 for safeTotalMoney
      const negativeStats = calculateBudget(
        { totalMoney: -500, startDate: '2026-08-01', endDate: '2026-08-30' },
        [{ id: 'i3', type: 'income', amount: 400, date: '2026-08-01' }],
        '2026-08-01'
      );
      expect(negativeStats.totalAddedMoney).toBe(400);
      expect(negativeStats.totalIncoming).toBe(400);
    });

    it('keeps totalIncoming stable when bills or lending transactions are added', () => {
      const config: BudgetConfig = {
        totalMoney: 5000,
        startDate: '2026-08-01',
        endDate: '2026-08-30'
      };
      const incomeTx: Transaction = { id: 'i1', type: 'income', amount: 1000, date: '2026-08-01' };

      const baseline = calculateBudget(config, [incomeTx], '2026-08-05');
      expect(baseline.totalIncoming).toBe(6000);

      const billTx: Transaction = { id: 'b1', type: 'bill', amount: 1500, date: '2026-08-02' };
      const lendTx: Transaction = { id: 'p1', type: 'person', direction: 'gave', amount: 1000, date: '2026-08-03', personId: 'friend-1' };

      const afterBillsAndLending = calculateBudget(config, [incomeTx, billTx, lendTx], '2026-08-05');

      // Denominator stability: totalIncoming must NOT decrease
      expect(afterBillsAndLending.totalIncoming).toBe(6000);
      expect(afterBillsAndLending.effectiveTotalBudget).toBe(3500);
      expect(afterBillsAndLending.moneyLeft).toBe(3500);
    });

    it('computes incomingProgressPercentage against totalIncoming and clamps to [0, 100]', () => {
      const config: BudgetConfig = {
        totalMoney: 4000,
        startDate: '2026-08-01',
        endDate: '2026-08-30'
      };
      const transactions: Transaction[] = [
        { id: 'i1', type: 'income', amount: 1000, date: '2026-08-01' }, // totalIncoming = 5000
        { id: 'b1', type: 'bill', amount: 1000, date: '2026-08-01' },   // moneyLeft = 4000
        { id: 'e1', type: 'expense', amount: 1500, date: '2026-08-02' } // moneyLeft = 2500
      ];

      const stats = calculateBudget(config, transactions, '2026-08-02');
      expect(stats.totalIncoming).toBe(5000);
      expect(stats.moneyLeft).toBe(2500);
      expect(stats.incomingProgressPercentage).toBe(50);

      // Zero totalIncoming yields 0%
      const zeroStats = calculateBudget({ totalMoney: 0, startDate: '2026-08-01', endDate: '2026-08-30' }, [], '2026-08-01');
      expect(zeroStats.totalIncoming).toBe(0);
      expect(zeroStats.incomingProgressPercentage).toBe(0);

      // Borrowing pushes moneyLeft above totalIncoming -> clamped to 100%
      const borrowedStats = calculateBudget(
        config,
        [{ id: 'b-in', type: 'person', direction: 'took', amount: 1000, date: '2026-08-01', personId: 'friend-1' }],
        '2026-08-01'
      );
      expect(borrowedStats.totalIncoming).toBe(4000);
      expect(borrowedStats.moneyLeft).toBe(5000);
      expect(borrowedStats.incomingProgressPercentage).toBe(100);
    });
  });
});
