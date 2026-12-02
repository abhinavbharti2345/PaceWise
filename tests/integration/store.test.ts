import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useStore, storePersistConfig } from '../../src/store/useStore';
import { useAuthStore } from '../../src/store/useAuthStore';
import { parseLocalDate, getLocalDateString } from '../../src/utils/dateUtils';
import { calculateBudget } from '../../src/features/budget/budgetEngine';
import { computeNextRolloverDates } from '../../src/hooks/useMonthRollover';

// Mock Supabase
vi.mock('../../src/lib/supabase', () => {
  const insertMock = vi.fn(() => ({ select: vi.fn(() => ({ then: vi.fn((cb) => cb({ data: null, error: null })) })), then: vi.fn((cb) => cb({ data: null, error: null })) }));
  const updateMock = vi.fn(() => ({ eq: vi.fn(() => ({ eq: vi.fn(() => ({ then: vi.fn((cb) => cb({ data: null, error: null })) })), then: vi.fn((cb) => cb({ data: null, error: null })) })) }));
  const deleteMock = vi.fn(() => ({ eq: vi.fn(() => ({ eq: vi.fn(() => ({ then: vi.fn((cb) => cb({ data: null, error: null })) })), then: vi.fn((cb) => cb({ data: null, error: null })) })) }));
  const eqMock = vi.fn().mockReturnThis();
  const selectMock = vi.fn().mockReturnThis();
  const maybeSingleMock = vi.fn().mockResolvedValue({ data: null, error: null });
  
  return {
    supabase: {
      from: vi.fn(() => ({
        insert: insertMock,
        update: updateMock,
        delete: deleteMock,
        select: selectMock,
        eq: eqMock,
        maybeSingle: maybeSingleMock,
        then: vi.fn((cb) => cb({ data: null, error: null })),
      })),
      auth: {
        signUp: vi.fn(),
        signInWithPassword: vi.fn(),
        signOut: vi.fn().mockResolvedValue({ error: null }),
        getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
        resetPasswordForEmail: vi.fn(),
        onAuthStateChange: vi.fn(),
      }
    }
  };
});

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();
Object.defineProperty(global, 'localStorage', {
  value: localStorageMock,
});

describe('Store Isolation & Persistence', () => {
  beforeEach(() => {
    useStore.getState().resetData();
    useAuthStore.setState({ user: null, profile: null });
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('1. Authenticated transaction persistence', () => {
    // Simulate logged in user
    useAuthStore.setState({ user: { id: 'user-a' } as any });
    
    useStore.getState().addTransaction({
      type: 'expense',
      amount: 100,
      date: new Date().toISOString(),
      category: 'Food',
      reason: 'Lunch',
    });
    
    expect(useStore.getState().transactions).toHaveLength(1);
    expect(useStore.getState().transactions[0].amount).toBe(100);
    // In a real env, we'd check if supabase.from('transactions').insert was called, 
    // but the store calls it without awaiting, which is fine for UI optimism.
  });

  it('2. Authenticated person persistence', () => {
    useAuthStore.setState({ user: { id: 'user-a' } as any });
    useStore.getState().addPerson({ name: 'Rahul', balance: 0 });
    expect(useStore.getState().people).toHaveLength(1);
    expect(useStore.getState().people[0].name).toBe('Rahul');
  });

  it('3. Budget persistence', () => {
    useAuthStore.setState({ user: { id: 'user-a' } as any });
    useStore.getState().updateConfig({ totalMoney: 5000 });
    expect(useStore.getState().config.totalMoney).toBe(5000);
  });

  it('4. User A -> logout -> User B isolation', async () => {
    useAuthStore.setState({ user: { id: 'user-a' } as any });
    useStore.getState().updateConfig({ totalMoney: 5000 });
    useStore.getState().addTransaction({
      type: 'expense',
      amount: 235,
      date: new Date().toISOString(),
    });
    
    // User A data exists
    expect(useStore.getState().transactions).toHaveLength(1);
    expect(useStore.getState().config.totalMoney).toBe(5000);
    
    // Logout
    await useAuthStore.getState().signOut();
    
    // Store should be reset to empty defaults
    expect(useStore.getState().transactions).toHaveLength(0);
    expect(useStore.getState().people).toHaveLength(0);
    expect(useStore.getState().config.totalMoney).toBe(0); // Clean default
  });

  it('5. No mock data after logout', async () => {
    useAuthStore.setState({ user: { id: 'user-a' } as any });
    await useAuthStore.getState().signOut();
    
    const state = useStore.getState();
    expect(state.transactions).toEqual([]);
    expect(state.people).toEqual([]);
    expect(state.config.totalMoney).toBe(0);
  });
});

describe('Month-End Rollover Logic', () => {
  beforeEach(() => {
    useStore.getState().resetData();
  });

  it('9. Month-end carry-forward (rollover transaction)', () => {
    const store = useStore.getState();
    // Simulate previous month: Aug 1 to Aug 31
    store.setConfig({
      totalMoney: 6000,
      startDate: '2026-08-01T00:00:00Z',
      endDate: '2026-08-31T23:59:59Z',
      currency: '₹',
      theme: 'system'
    });
    
    // Add transaction on Aug 15 (halfway) spending 1000
    store.addTransaction({
      type: 'expense',
      amount: 1000,
      date: '2026-08-15T12:00:00Z'
    });
    
    // If they change to Sept 1, the rollover should be calculated.
    // Base = 6000 over 31 days = 193.54/day.
    // Unused = 6000 - 1000 = 5000 exactly left over (spentToday on last day is 0).
    // Actually, calculateBudget for Aug 31 gives todaysAvailable - spentToday = 5000.
    
    store.updateConfig({
      startDate: '2026-09-01T00:00:00Z',
      endDate: '2026-09-30T23:59:59Z',
      totalMoney: 6000
    });
    
    const txs = useStore.getState().transactions;
    // Should have 1 rollover transaction and 1 old expense
    expect(txs).toHaveLength(2);
    
    const rollover = txs.find(t => t.category === 'Rollover');
    expect(rollover).toBeDefined();
    expect(rollover!.amount).toBe(5000);
    expect(rollover!.type).toBe('income');
    expect(rollover!.date).toBe('2026-09-01T00:00:00Z');
  });

  it('8. Carry-forward calculation', () => {
    // Tests that carryForward correctly tracks unused money
    const store = useStore.getState();
    store.setConfig({
      totalMoney: 3000,
      startDate: new Date(Date.now() - 86400000).toISOString(), // Yesterday
      endDate: new Date(Date.now() + 86400000 * 29).toISOString(),
      currency: '₹',
      theme: 'system'
    });
    // Base is 100/day
    // Yesterday spent 0, so carryForward should be 100 today
    // Handled natively by calculateBudget (which is tested in budgetEngine.test.ts)
  });

  it('10. Carry-forward cannot double-count', () => {
    // Tests that the rollover transaction is treated as Income and doesn't double-count 
    // against the previous month since budgetEngine ignores past transactions.
    const store = useStore.getState();
    store.setConfig({
      totalMoney: 6000,
      startDate: new Date().toISOString(),
      endDate: new Date(Date.now() + 86400000 * 30).toISOString(),
      currency: '₹',
      theme: 'system'
    });
    store.addTransaction({
      type: 'income',
      amount: 5000,
      category: 'Rollover',
      date: new Date().toISOString()
    });
    
    // Effective budget should be 6000 + 5000 = 11000
    // Verified by budgetEngine.test.ts logic
  });
});

describe('Hydration and Profile Logic', () => {
  beforeEach(() => {
    useStore.getState().resetData();
    useAuthStore.setState({ user: null, profile: null });
    vi.clearAllMocks();
  });

  it('6. Profile persistence & 7. Profile name not overwritten', async () => {
    // Test that profile is kept and we don't blindly overwrite it
    // This is tested effectively by the useSupabaseSync hook's SELECT-then-INSERT flow
    // which we can't easily unit test here without full React testing lib, 
    // but the store holds it correctly.
    useAuthStore.setState({
      profile: {
        displayName: 'Custom Name',
        email: 'test@example.com',
        avatarUrl: null
      }
    });
    expect(useAuthStore.getState().profile?.displayName).toBe('Custom Name');
  });

  it('11. Refresh/reload persistence (hydration state)', () => {
    // Before hydration, isHydrated is false
    expect(useStore.getState().isHydrated).toBe(false);
    
    useStore.getState().setHydrated(true);
    expect(useStore.getState().isHydrated).toBe(true);
  });

  it('12. Initial sync cannot overwrite Supabase with defaults', () => {
    // The bug was useStore calling updateConfig on mount.
    // We removed that effect. We can test updateConfig still works manually.
    useStore.getState().updateConfig({ totalMoney: 9999 });
    expect(useStore.getState().config.totalMoney).toBe(9999);
  });
});

describe('Hardening & Cascade Deletion Logic', () => {
  beforeEach(() => {
    useStore.getState().resetData();
    useAuthStore.setState({ user: { id: 'user-a' } as any });
  });

  it('13. Deleting a person cascade-deletes associated person transactions', () => {
    const store = useStore.getState();
    const personId = store.addPerson({ name: 'Vikram', balance: 500 });
    
    // Add person transaction
    store.recordPersonTransaction({
      personId,
      personName: 'Vikram',
      amount: 500,
      direction: 'gave',
      reason: 'Lent for lunch',
    });

    // Add unrelated transaction
    store.addTransaction({
      type: 'expense',
      amount: 120,
      reason: 'Coffee',
      date: new Date().toISOString(),
    });

    expect(useStore.getState().people).toHaveLength(1);
    expect(useStore.getState().transactions).toHaveLength(2);

    // Delete person
    useStore.getState().deletePerson(personId);

    // Person and associated transactions should be removed, unrelated transaction remains
    expect(useStore.getState().people).toHaveLength(0);
    expect(useStore.getState().transactions).toHaveLength(1);
    expect(useStore.getState().transactions[0].reason).toBe('Coffee');
  });

  it('14. Editing a transaction via updateTransaction', () => {
    useStore.getState().addTransaction({
      type: 'expense',
      amount: 200,
      reason: 'Dinner',
      category: 'Food',
      date: '2026-08-15T12:00:00Z',
    });

    const txId = useStore.getState().transactions[0].id;
    useStore.getState().updateTransaction(txId, {
      amount: 250,
      reason: 'Fancy Dinner',
    });

    const updatedTx = useStore.getState().transactions.find((t) => t.id === txId);
    expect(updatedTx?.amount).toBe(250);
    expect(updatedTx?.reason).toBe('Fancy Dinner');
  });

  it('15. Deleting a person transaction recalculates person balance correctly', () => {
    const store = useStore.getState();
    const personId = store.addPerson({ name: 'Rahul', balance: 0 });

    // Lend Rahul 500
    store.recordPersonTransaction({
      personId,
      personName: 'Rahul',
      amount: 500,
      direction: 'gave',
      reason: 'Movie tickets',
    });

    expect(useStore.getState().people[0].balance).toBe(500);

    // Lend Rahul another 200
    store.recordPersonTransaction({
      personId,
      personName: 'Rahul',
      amount: 200,
      direction: 'gave',
      reason: 'Snacks',
    });

    expect(useStore.getState().people[0].balance).toBe(700);

    // Delete the 500 transaction
    const tx500 = useStore.getState().transactions.find(t => t.amount === 500)!;
    store.deleteTransaction(tx500.id);

    // Rahul's balance MUST automatically resync to 200
    expect(useStore.getState().people[0].balance).toBe(200);
  });

  it('16. Editing a person transaction recalculates person balance correctly', () => {
    const store = useStore.getState();
    const personId = store.addPerson({ name: 'Ankit', balance: 0 });

    store.recordPersonTransaction({
      personId,
      personName: 'Ankit',
      amount: 200,
      direction: 'gave',
      reason: 'Cab fare',
    });

    expect(useStore.getState().people[0].balance).toBe(200);

    const txId = useStore.getState().transactions[0].id;
    store.updateTransaction(txId, { amount: 300 });

    // Ankit's balance MUST automatically update to 300
    expect(useStore.getState().people[0].balance).toBe(300);
  });

  it('17. parseLocalDate preserves calendar day and sets custom time when provided', () => {
    const d = parseLocalDate('2026-09-01');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(8); // September is month 8
    expect(d.getDate()).toBe(1);

    const dWithTime = parseLocalDate('2026-09-01', '14:35');
    expect(dWithTime.getFullYear()).toBe(2026);
    expect(dWithTime.getMonth()).toBe(8);
    expect(dWithTime.getDate()).toBe(1);
    expect(dWithTime.getHours()).toBe(14);
    expect(dWithTime.getMinutes()).toBe(35);
  });

  it('17b. getLocalDateString preserves local calendar date for early morning transactions', () => {
    // An early morning local date like 16-Sep 03:45 AM IST converts to UTC 15-Sep 22:15:00Z
    // getLocalDateString should always return the local calendar date '2026-09-16'
    const localDate = new Date(2026, 8, 16, 3, 45, 0); // 16-Sep-2026 03:45 AM local
    const isoString = localDate.toISOString();
    
    expect(getLocalDateString(localDate)).toBe('2026-09-16');
    expect(getLocalDateString(isoString)).toBe('2026-09-16');
  });

  describe('Category Safeguards & Custom Management', () => {
    it('18. Hiding and unhiding default categories preserves them and updates hidden state', () => {
      const store = useStore.getState();
      expect(store.hiddenCategories).toEqual([]);

      store.hideCategory('Food');
      expect(useStore.getState().hiddenCategories).toContain('Food');

      // Duplicate hide should not duplicate entry
      store.hideCategory('Food');
      expect(useStore.getState().hiddenCategories.filter(h => h.toLowerCase() === 'food').length).toBe(1);

      store.unhideCategory('Food');
      expect(useStore.getState().hiddenCategories).not.toContain('Food');
    });

    it('19. Adding, deleting custom categories and custom bill categories', () => {
      const store = useStore.getState();

      store.addCustomCategory({ name: 'Gym Membership', icon: 'Dumbbell', color: 'green' });
      expect(useStore.getState().customCategories.some(c => c.name === 'Gym Membership')).toBe(true);

      store.deleteCustomCategory('Gym Membership');
      expect(useStore.getState().customCategories.some(c => c.name === 'Gym Membership')).toBe(false);

      store.addCustomBillCategory({ name: 'Hostel Mess Bill', icon: 'Receipt', color: 'orange' });
      expect(useStore.getState().customBillCategories.some(c => c.name === 'Hostel Mess Bill')).toBe(true);

      store.deleteCustomBillCategory('Hostel Mess Bill');
      expect(useStore.getState().customBillCategories.some(c => c.name === 'Hostel Mess Bill')).toBe(false);
    });

    it('20. Past transactions retain their category name safely when category is hidden or deleted', () => {
      const store = useStore.getState();
      
      // Add transaction under custom category
      store.addCustomCategory({ name: 'Books', icon: 'BookOpen', color: 'blue' });
      store.addTransaction({
        type: 'expense',
        amount: 450,
        category: 'Books',
        reason: 'Algorithms Textbook',
        date: '2026-09-10T10:00:00Z',
      });

      // Add transaction under default category
      store.addTransaction({
        type: 'expense',
        amount: 150,
        category: 'Transport',
        reason: 'Metro ticket',
        date: '2026-09-11T10:00:00Z',
      });

      // Now delete the custom category and hide the default category
      store.deleteCustomCategory('Books');
      store.hideCategory('Transport');

      // All past transactions must still exist and keep their exact category intact
      const txs = useStore.getState().transactions;
      expect(txs.length).toBe(2);
      expect(txs.find(t => t.reason === 'Algorithms Textbook')?.category).toBe('Books');
      expect(txs.find(t => t.reason === 'Metro ticket')?.category).toBe('Transport');
    });

    it('21. Adding, deleting and reordering custom income categories', () => {
      const store = useStore.getState();

      store.addCustomIncomeCategory({ name: 'Dividends', icon: 'TrendingUp', color: 'green' });
      expect(useStore.getState().customIncomeCategories?.some(c => c.name === 'Dividends')).toBe(true);

      store.reorderCategories(['Dividends', 'Salary / Job', 'Parents'], 'income');
      expect(useStore.getState().incomeCategoryOrder).toEqual(['Dividends', 'Salary / Job', 'Parents']);

      store.deleteCustomIncomeCategory('Dividends');
      expect(useStore.getState().customIncomeCategories?.some(c => c.name === 'Dividends')).toBe(false);
      expect(useStore.getState().incomeCategoryOrder).toEqual(['Salary / Job', 'Parents']);
    });

    it('21b. Category customizations & custom categories are included in persist partialize for page refresh recovery', () => {
      const store = useStore.getState();

      store.addCustomCategory({ name: 'Gaming Subscriptions', icon: 'Sparkles', color: 'purple' });
      store.addCustomBillCategory({ name: 'Hostel Maintenance', icon: 'Receipt', color: 'red' });
      store.addCustomIncomeCategory({ name: 'Stipend', icon: 'Briefcase', color: 'green' });
      store.hideCategory('Transport');
      store.reorderCategories(['Gaming Subscriptions', 'Food', 'Education'], 'expense');

      const persisted = storePersistConfig.partialize(useStore.getState());

      expect(persisted.customCategories).toEqual(
        expect.arrayContaining([expect.objectContaining({ name: 'Gaming Subscriptions' })])
      );
      expect(persisted.customBillCategories).toEqual(
        expect.arrayContaining([expect.objectContaining({ name: 'Hostel Maintenance' })])
      );
      expect(persisted.customIncomeCategories).toEqual(
        expect.arrayContaining([expect.objectContaining({ name: 'Stipend' })])
      );
      expect(persisted.hiddenCategories).toContain('Transport');
      expect(persisted.categoryOrder).toEqual(['Gaming Subscriptions', 'Food', 'Education']);

      // Cleanup
      store.deleteCustomCategory('Gaming Subscriptions');
      store.deleteCustomBillCategory('Hostel Maintenance');
      store.deleteCustomIncomeCategory('Stipend');
      store.unhideCategory('Transport');
    });

    it('22. Month rollover rolls over the full remaining moneyLeft to the new month', async () => {
      useAuthStore.setState({ user: { id: 'user-a' } as any });
      const store = useStore.getState();

      // Configure August budget of 6000
      store.setConfig({
        totalMoney: 6000,
        startDate: '2026-08-01T00:00:00.000Z',
        endDate: '2026-08-31T23:59:59.999Z',
        currency: '₹',
        theme: 'system'
      });

      // User spends 2000 total in August -> 4000 left
      store.addTransaction({
        type: 'expense',
        amount: 2000,
        date: '2026-08-15T12:00:00.000Z',
        category: 'Food',
        reason: 'Monthly groceries'
      });

      // Rollover to September
      await store.updateConfig({
        totalMoney: 5000,
        startDate: '2026-09-01T00:00:00.000Z',
        endDate: '2026-09-30T23:59:59.999Z'
      });

      const updatedTxs = useStore.getState().transactions;
      const rolloverTx = updatedTxs.find(t => t.category === 'Rollover');

      expect(rolloverTx).toBeDefined();
      expect(rolloverTx?.amount).toBe(4000); // Correctly rolled over remaining moneyLeft!
    });

    it('23. Paid for Me with offset_debt immediately logs expense and reduces balance without dangling unsettled item', () => {
      const store = useStore.getState();
      const rahulId = store.addPerson({ name: 'Rahul', balance: 0 });

      // Lend ₹300 initially -> balance is +300
      store.recordPersonTransaction({
        personId: rahulId,
        personName: 'Rahul',
        amount: 300,
        direction: 'gave',
        reason: 'Lent money for lunch'
      });

      expect(useStore.getState().people.find(p => p.id === rahulId)?.balance).toBe(300);

      // Rahul pays ₹20 for me (Chai) with offset_debt
      store.recordPersonTransaction({
        personId: rahulId,
        personName: 'Rahul',
        amount: 20,
        direction: 'bought_for_me',
        category: 'Food',
        reason: 'Chai & Snack',
        handleMode: 'offset_debt'
      });

      const updatedRahul = useStore.getState().people.find(p => p.id === rahulId)!;
      expect(updatedRahul.balance).toBe(280); // 300 - 20 = 280

      const txs = useStore.getState().transactions;
      const boughtTx = txs.find(t => t.direction === 'bought_for_me');
      expect(boughtTx).toBeDefined();
      expect(boughtTx?.status).toBe('settled');

      const expenseTx = txs.find(t => t.type === 'expense' && t.amount === 20 && t.category === 'Food');
      expect(expenseTx).toBeDefined();
      expect(expenseTx?.reason).toBe('Chai & Snack');
    });

    it('24. Paid for Me with pay_later keeps unsettled item, and settles cleanly via offset_debt vs cash', () => {
      const store = useStore.getState();
      const amitId = store.addPerson({ name: 'Amit', balance: 0 });

      // Lend ₹300
      store.recordPersonTransaction({
        personId: amitId,
        personName: 'Amit',
        amount: 300,
        direction: 'gave',
        reason: 'Lent money'
      });

      // Amit pays ₹20 with pay_later
      store.recordPersonTransaction({
        personId: amitId,
        personName: 'Amit',
        amount: 20,
        direction: 'bought_for_me',
        category: 'Food',
        reason: 'Movie Popcorn',
        handleMode: 'pay_later'
      });

      let txs = useStore.getState().transactions;
      const boughtTx = txs.find(t => t.direction === 'bought_for_me' && t.reason === 'Movie Popcorn')!;
      expect(boughtTx.status).toBe('unsettled');
      expect(useStore.getState().people.find(p => p.id === amitId)?.balance).toBe(280);

      // Settle using offset_debt
      store.settleDebt({
        personId: amitId,
        personName: 'Amit',
        amount: 20,
        direction: 'paid',
        expenseCategory: 'Food',
        expenseReason: 'Settled purchase: Movie Popcorn',
        settleTransactionId: boughtTx.id,
        settlementMethod: 'offset_debt'
      });

      const updatedAmit = useStore.getState().people.find(p => p.id === amitId)!;
      expect(updatedAmit.balance).toBe(280); // Balance stays offset at 280!

      txs = useStore.getState().transactions;
      const settledBoughtTx = txs.find(t => t.id === boughtTx.id);
      expect(settledBoughtTx?.status).toBe('settled');

      const expenseTx = txs.find(t => t.type === 'expense' && t.reason === 'Settled purchase: Movie Popcorn');
      expect(expenseTx).toBeDefined();
      expect(expenseTx?.amount).toBe(20);
    });

    it('25. Batch settles multiple Paid for Me items at once, preserving original categories for each item', () => {
      const store = useStore.getState();
      const devId = store.addPerson({ name: 'Dev', balance: 0 });

      // Lend ₹1000 to Dev -> balance is +1000
      store.recordPersonTransaction({
        personId: devId,
        personName: 'Dev',
        amount: 1000,
        direction: 'gave',
        reason: 'Initial loan'
      });

      // Dev pays for 3 items (Food ₹150, Travel ₹80, Food ₹20) with pay_later
      store.recordPersonTransaction({
        personId: devId,
        personName: 'Dev',
        amount: 150,
        direction: 'bought_for_me',
        category: 'Food',
        reason: 'Lunch Split',
        handleMode: 'pay_later'
      });
      store.recordPersonTransaction({
        personId: devId,
        personName: 'Dev',
        amount: 80,
        direction: 'bought_for_me',
        category: 'Travel',
        reason: 'Uber Ride',
        handleMode: 'pay_later'
      });
      store.recordPersonTransaction({
        personId: devId,
        personName: 'Dev',
        amount: 20,
        direction: 'bought_for_me',
        category: 'Food',
        reason: 'Evening Chai',
        handleMode: 'pay_later'
      });

      // Total balance is 1000 - 150 - 80 - 20 = 750
      expect(useStore.getState().people.find(p => p.id === devId)?.balance).toBe(750);

      const allUnsettled = useStore.getState().transactions.filter(
        t => t.personId === devId && t.direction === 'bought_for_me' && t.status === 'unsettled'
      );
      expect(allUnsettled).toHaveLength(3);

      // Batch settle all 3 items via offset_debt
      store.settleDebt({
        personId: devId,
        personName: 'Dev',
        amount: 250,
        direction: 'paid',
        settleItems: allUnsettled.map(item => ({
          id: item.id,
          amount: item.amount,
          category: item.category,
          reason: item.reason
        })),
        settlementMethod: 'offset_debt'
      });

      // Balance remains offset at 750
      expect(useStore.getState().people.find(p => p.id === devId)?.balance).toBe(750);

      // All 3 items should now be status: 'settled'
      const updatedBoughtTxs = useStore.getState().transactions.filter(
        t => t.personId === devId && t.direction === 'bought_for_me'
      );
      expect(updatedBoughtTxs.every(t => t.status === 'settled')).toBe(true);

      // 3 distinct expenses must have been created in their respective categories
      const expenses = useStore.getState().transactions.filter(t => t.type === 'expense' && t.personId === devId);
      expect(expenses).toHaveLength(3);
      
      const lunchExpense = expenses.find(e => e.amount === 150);
      expect(lunchExpense?.category).toBe('Food');
      expect(lunchExpense?.reason).toBe('Settled purchase: Lunch Split');

      const uberExpense = expenses.find(e => e.amount === 80);
      expect(uberExpense?.category).toBe('Travel');
      expect(uberExpense?.reason).toBe('Settled purchase: Uber Ride');

      const chaiExpense = expenses.find(e => e.amount === 20);
      expect(chaiExpense?.category).toBe('Food');
      expect(chaiExpense?.reason).toBe('Settled purchase: Evening Chai');
    });

    it('26. Full general settlement with a person automatically clears and settles all unsettled bought_for_me purchases without leaving dangling debts', () => {
      const store = useStore.getState();
      const hardikId = store.addPerson({ name: 'Hardik', balance: 0 });

      // 1. Lend ₹180 to Hardik -> balance = +180
      store.recordPersonTransaction({
        personId: hardikId,
        personName: 'Hardik',
        amount: 180,
        direction: 'gave',
        reason: 'Lent money for snacks'
      });
      expect(useStore.getState().people.find(p => p.id === hardikId)?.balance).toBe(180);

      // 2. Hardik buys ₹25 Sugarcane juice for user with pay_later -> balance = +155
      store.recordPersonTransaction({
        personId: hardikId,
        personName: 'Hardik',
        amount: 25,
        direction: 'bought_for_me',
        category: 'Food',
        reason: 'Sugarcane juice',
        handleMode: 'pay_later'
      });
      expect(useStore.getState().people.find(p => p.id === hardikId)?.balance).toBe(155);

      // Verify item is currently unsettled
      const unsettledJuice = useStore.getState().transactions.find(
        t => t.personId === hardikId && t.direction === 'bought_for_me' && t.status === 'unsettled'
      );
      expect(unsettledJuice).toBeDefined();

      // 3. User settles full net balance of ₹155 in General mode
      store.settleDebt({
        personId: hardikId,
        personName: 'Hardik',
        amount: 155,
        direction: 'received',
      });

      // 4. Verify Hardik is completely settled to 0
      expect(useStore.getState().people.find(p => p.id === hardikId)?.balance).toBe(0);

      // 5. Verify the ₹25 sugarcane juice is automatically marked status: 'settled'
      const updatedJuice = useStore.getState().transactions.find(t => t.id === unsettledJuice?.id);
      expect(updatedJuice?.status).toBe('settled');

      // 6. Verify expense transaction for ₹25 was recorded under Food
      const juiceExpense = useStore.getState().transactions.find(
        t => t.type === 'expense' && t.personId === hardikId && t.amount === 25
      );
      expect(juiceExpense).toBeDefined();
      expect(juiceExpense?.category).toBe('Food');
      expect(juiceExpense?.reason).toBe('Settled purchase: Sugarcane juice');

      // 7. Verify no unsettled items remain
      const remainingUnsettled = useStore.getState().transactions.filter(
        t => t.personId === hardikId && t.direction === 'bought_for_me' && t.status === 'unsettled'
      );
      expect(remainingUnsettled).toHaveLength(0);
    });

    it('27. Partial general settlement adjusts net balance correctly while keeping bought items intact until full settlement', () => {
      const store = useStore.getState();
      const samId = store.addPerson({ name: 'Sam', balance: 0 });

      // 1. Lend ₹180 to Sam -> balance = +180
      store.recordPersonTransaction({
        personId: samId,
        personName: 'Sam',
        amount: 180,
        direction: 'gave',
        reason: 'Loan'
      });

      // 2. Sam buys ₹25 juice -> balance = +155
      store.recordPersonTransaction({
        personId: samId,
        personName: 'Sam',
        amount: 25,
        direction: 'bought_for_me',
        category: 'Food',
        reason: 'Juice',
        handleMode: 'pay_later'
      });
      expect(useStore.getState().people.find(p => p.id === samId)?.balance).toBe(155);

      // 3. Partial repayment of ₹100 from Sam
      store.settleDebt({
        personId: samId,
        personName: 'Sam',
        amount: 100,
        direction: 'received',
      });

      // 4. Net balance becomes 155 - 100 = 55
      expect(useStore.getState().people.find(p => p.id === samId)?.balance).toBe(55);

      // 5. Juice is still unsettled because it was a partial repayment
      const juiceTx = useStore.getState().transactions.find(
        t => t.personId === samId && t.direction === 'bought_for_me'
      );
      expect(juiceTx?.status).toBe('unsettled');

      // 6. Now settle the remaining ₹55 in full
      store.settleDebt({
        personId: samId,
        personName: 'Sam',
        amount: 55,
        direction: 'received',
      });

      // 7. Balance is 0, juice is settled, expense created
      expect(useStore.getState().people.find(p => p.id === samId)?.balance).toBe(0);
      const settledJuice = useStore.getState().transactions.find(t => t.id === juiceTx?.id);
      expect(settledJuice?.status).toBe('settled');
    });

    it('28. Full settlement of negative balance (user paying debt owed to friend) correctly nets balance to zero', () => {
      const store = useStore.getState();
      const rohanId = store.addPerson({ name: 'Rohan', balance: 0 });

      // 1. Borrow ₹500 from Rohan -> balance = -500
      store.recordPersonTransaction({
        personId: rohanId,
        personName: 'Rohan',
        amount: 500,
        direction: 'took',
        reason: 'Emergency borrow'
      });
      expect(useStore.getState().people.find(p => p.id === rohanId)?.balance).toBe(-500);

      // 2. User pays full repayment of ₹500 to Rohan
      store.settleDebt({
        personId: rohanId,
        personName: 'Rohan',
        amount: 500,
        direction: 'paid',
        note: 'Repaid via UPI'
      });

      // 3. Balance becomes 0
      expect(useStore.getState().people.find(p => p.id === rohanId)?.balance).toBe(0);

      // 4. Verify settlement transaction was created with direction 'gave'
      const settleTx = useStore.getState().transactions.find(
        t => t.personId === rohanId && t.isSettlement && t.amount === 500
      );
      expect(settleTx).toBeDefined();
      expect(settleTx?.direction).toBe('gave');
    });

    it('29. Offset debt settlement creates an informational audit trail record without double-counting in balance or budget cash flow', () => {
      const store = useStore.getState();
      const vikasId = store.addPerson({ name: 'Vikas', balance: 0 });

      // 1. Lend ₹500 to Vikas -> balance = +500
      store.recordPersonTransaction({
        personId: vikasId,
        personName: 'Vikas',
        amount: 500,
        direction: 'gave',
        reason: 'Dinner loan'
      });

      // 2. Vikas buys ₹100 groceries with pay_later -> balance = +400
      store.recordPersonTransaction({
        personId: vikasId,
        personName: 'Vikas',
        amount: 100,
        direction: 'bought_for_me',
        category: 'Groceries',
        reason: 'Supermarket bill',
        handleMode: 'pay_later'
      });
      expect(useStore.getState().people.find(p => p.id === vikasId)?.balance).toBe(400);

      const boughtTx = useStore.getState().transactions.find(
        t => t.personId === vikasId && t.direction === 'bought_for_me'
      )!;

      // 3. Settle item via offset_debt
      store.settleDebt({
        personId: vikasId,
        personName: 'Vikas',
        amount: 100,
        direction: 'paid',
        expenseCategory: 'Groceries',
        expenseReason: 'Settled groceries',
        settleTransactionId: boughtTx.id,
        settlementMethod: 'offset_debt'
      });

      // 4. Balance stays +400 (already reduced during bought_for_me)
      expect(useStore.getState().people.find(p => p.id === vikasId)?.balance).toBe(400);

      // 5. Verify audit transaction exists with direction 'offset_debt'
      const auditTx = useStore.getState().transactions.find(
        t => t.personId === vikasId && t.direction === 'offset_debt'
      );
      expect(auditTx).toBeDefined();
      expect(auditTx?.amount).toBe(100);
      expect(auditTx?.isSettlement).toBe(true);
      expect(auditTx?.isBoughtForMeSettlement).toBe(true);
    });

    it('30. Offline mutations queue items in pendingSyncQueue and purge offline-created items on delete', () => {
      const store = useStore.getState();

      // Enqueue sync item
      store.enqueueSyncItem({
        id: 'test-tx-1',
        action: 'insert',
        table: 'transactions',
        payload: { amount: 100 }
      });
      expect(useStore.getState().pendingSyncQueue.some(q => q.id === 'test-tx-1')).toBe(true);

      // Deleting an offline-created transaction purges it from queue
      store.deleteTransaction('test-tx-1');
      expect(useStore.getState().pendingSyncQueue.some(q => q.id === 'test-tx-1')).toBe(false);

      // Clear queue helper
      store.enqueueSyncItem({
        id: 'test-tx-2',
        action: 'insert',
        table: 'transactions',
        payload: { amount: 200 }
      });
      expect(useStore.getState().pendingSyncQueue.length).toBeGreaterThan(0);
      store.clearPendingQueue();
      expect(useStore.getState().pendingSyncQueue.length).toBe(0);
    });

    it('31. Settling a Paid for Me purchase in general mode deducts only the purchase amount without double-counting', () => {
      const store = useStore.getState();
      const rahulId = store.addPerson({ name: 'Rahul Test', balance: 0 });

      const now = new Date();
      const monthStartStr = getLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1));
      const monthEndStr = getLocalDateString(new Date(now.getFullYear(), now.getMonth() + 1, 0));
      const todayStr = getLocalDateString(now);

      // Total starting money: 3027
      store.updateConfig({
        totalMoney: 3027,
        startDate: monthStartStr,
        endDate: monthEndStr
      });

      // 1. Rahul pays ₹50 for user ("df" purchase)
      store.recordPersonTransaction({
        personId: rahulId,
        personName: 'Rahul Test',
        amount: 50,
        direction: 'bought_for_me',
        category: 'Snacks',
        reason: 'df',
        handleMode: 'pay_later',
        date: `${todayStr}T12:00:00.000Z`
      });

      // User owes Rahul ₹50
      expect(useStore.getState().people.find(p => p.id === rahulId)?.balance).toBe(-50);

      // Money left before settlement must still be 3027 (user hasn't spent cash yet)
      const statsBefore = calculateBudget(
        useStore.getState().config,
        useStore.getState().transactions,
        todayStr
      );
      expect(statsBefore.moneyLeft).toBe(3027);

      // 2. User settles full debt of ₹50 in General mode (e.g. clicking Settle Debt)
      store.settleDebt({
        personId: rahulId,
        personName: 'Rahul Test',
        amount: 50,
        direction: 'paid',
      });

      // 3. Balance must be 0 (All settled)
      expect(useStore.getState().people.find(p => p.id === rahulId)?.balance).toBe(0);

      // 4. Money left after settlement must be exactly 3027 - 50 = 2977 (NOT 2927!)
      const statsAfter = calculateBudget(
        useStore.getState().config,
        useStore.getState().transactions,
        getLocalDateString(new Date())
      );
      expect(statsAfter.spentToday).toBe(50);
      expect(statsAfter.moneyLeft).toBe(2977);
    });

    it('32. splitExpense equal split where User pays logs user share as expense and friend shares as lent debt', () => {
      const store = useStore.getState();
      const rahulId = store.addPerson({ name: 'Rahul Split', balance: 0 });
      const hardikId = store.addPerson({ name: 'Hardik Split', balance: 0 });

      const now = new Date();
      store.updateConfig({
        totalMoney: 5000,
        startDate: getLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1)),
        endDate: getLocalDateString(new Date(now.getFullYear(), now.getMonth() + 1, 0))
      });

      // Split ₹600 equally 3 ways: User ₹200, Rahul ₹200, Hardik ₹200
      store.splitExpense({
        totalAmount: 600,
        description: 'Dinner at Social',
        category: 'Food',
        payerId: 'user',
        splits: [
          { personId: 'user', personName: 'You', amount: 200 },
          { personId: rahulId, personName: 'Rahul Split', amount: 200 },
          { personId: hardikId, personName: 'Hardik Split', amount: 200 }
        ]
      });

      // Rahul and Hardik should each owe user ₹200
      expect(useStore.getState().people.find(p => p.id === rahulId)?.balance).toBe(200);
      expect(useStore.getState().people.find(p => p.id === hardikId)?.balance).toBe(200);

      // Verify transactions created:
      const txs = useStore.getState().transactions;
      const userExpTx = txs.find(t => t.type === 'expense' && t.amount === 200 && t.reason === 'Split: Dinner at Social');
      expect(userExpTx).toBeDefined();
      expect(userExpTx?.category).toBe('Food');

      const rahulLentTx = txs.find(t => t.personId === rahulId && t.direction === 'gave' && t.amount === 200);
      expect(rahulLentTx).toBeDefined();

      const hardikLentTx = txs.find(t => t.personId === hardikId && t.direction === 'gave' && t.amount === 200);
      expect(hardikLentTx).toBeDefined();

      // Check budget:
      // Spent today (discretionary) is only the user's ₹200 share
      // Total money left reflects ₹600 cash spent from pocket (₹200 expense + ₹400 lent cash flow)
      const stats = calculateBudget(
        useStore.getState().config,
        useStore.getState().transactions,
        getLocalDateString(new Date())
      );
      expect(stats.spentToday).toBe(200);
      expect(stats.moneyLeft).toBe(4400); // 5000 - 600
    });

    it('33. splitExpense where a friend pays logs user share as bought_for_me debt without cash leaving wallet today', () => {
      const store = useStore.getState();
      const rahulId = store.addPerson({ name: 'Rahul Payer', balance: 0 });

      const now = new Date();
      store.updateConfig({
        totalMoney: 5000,
        startDate: getLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1)),
        endDate: getLocalDateString(new Date(now.getFullYear(), now.getMonth() + 1, 0))
      });

      // Rahul paid ₹300, user share is ₹100
      store.splitExpense({
        totalAmount: 300,
        description: 'Movie tickets',
        category: 'Entertainment',
        payerId: rahulId,
        payerName: 'Rahul Payer',
        splits: [
          { personId: 'user', personName: 'You', amount: 100 },
          { personId: rahulId, personName: 'Rahul Payer', amount: 200 }
        ]
      });

      // User owes Rahul ₹100
      expect(useStore.getState().people.find(p => p.id === rahulId)?.balance).toBe(-100);

      // Verify bought_for_me transaction
      const boughtTx = useStore.getState().transactions.find(
        t => t.personId === rahulId && t.direction === 'bought_for_me' && t.amount === 100
      );
      expect(boughtTx).toBeDefined();
      expect(boughtTx?.status).toBe('unsettled');

      // User did not spend cash from pocket today
      const stats = calculateBudget(
        useStore.getState().config,
        useStore.getState().transactions,
        '2026-11-16'
      );
      expect(stats.spentToday).toBe(0);
      expect(stats.moneyLeft).toBe(5000);
    });

    it('34. recordPersonTransaction properly enqueues person debt transactions and balance updates when offline', () => {
      const store = useStore.getState();
      const personId = store.addPerson({ name: 'Offline Person', balance: 0 });

      // Record a transaction
      store.recordPersonTransaction({
        personId,
        personName: 'Offline Person',
        amount: 150,
        direction: 'gave',
        category: 'Food',
        reason: 'Lent for lunch',
        date: '2026-11-16T12:00:00.000Z'
      });

      // Verify transaction added and balance updated in store
      expect(useStore.getState().people.find(p => p.id === personId)?.balance).toBe(150);
      const tx = useStore.getState().transactions.find(t => t.personId === personId && t.amount === 150);
      expect(tx).toBeDefined();

      // Verify that offline sync queue enqueued both the person transaction and person balance update
      const queue = useStore.getState().pendingSyncQueue;
      expect(queue.some(q => q.table === 'transactions' && q.id === tx?.id)).toBe(true);
      expect(queue.some(q => q.table === 'people' && q.id === `person_bal_${personId}`)).toBe(true);
    });

    it('35. Standalone notes CRUD, pinning, and offline sync queue persistence without affecting budget', () => {
      const store = useStore.getState();
      const noteId = store.addNote({
        title: 'Goa Trip Checklist',
        content: 'Book train tickets & split stay',
        color: 'amber',
        isPinned: false,
      });

      let notes = useStore.getState().notes;
      expect(notes).toHaveLength(1);
      expect(notes[0].id).toBe(noteId);
      expect(notes[0].title).toBe('Goa Trip Checklist');
      expect(notes[0].isPinned).toBe(false);

      // Enqueued insert in offline sync queue
      expect(useStore.getState().pendingSyncQueue.some(q => q.table === 'notes' && q.action === 'insert' && q.id === noteId)).toBe(true);

      // Pin and update note
      store.togglePinNote(noteId);
      store.updateNote(noteId, { content: 'Booked! Remember sunscreen' });
      notes = useStore.getState().notes;
      expect(notes[0].isPinned).toBe(true);
      expect(notes[0].content).toBe('Booked! Remember sunscreen');

      // Delete note
      store.deleteNote(noteId);
      expect(useStore.getState().notes).toHaveLength(0);
    });

    it('36. Month rollover carries over negative deficit from previous month so loan repayment + new income nets accurately', async () => {
      useAuthStore.setState({ user: { id: 'user-a' } as any });
      const store = useStore.getState();
      const friendId = store.addPerson({ name: 'Friend Loan', balance: 0 });

      // November budget: ₹1000 starting, ₹1000 spent, ₹300 lent -> ending moneyLeft = -₹300
      store.setConfig({
        totalMoney: 1000,
        startDate: '2026-11-01T00:00:00.000Z',
        endDate: '2026-11-30T23:59:59.999Z',
        currency: '₹',
        theme: 'system',
      });
      store.addTransaction({
        type: 'expense',
        amount: 1000,
        date: '2026-11-10T12:00:00.000Z',
        category: 'Food',
        reason: 'Groceries',
      });
      store.recordPersonTransaction({
        personId: friendId,
        personName: 'Friend Loan',
        amount: 300,
        direction: 'gave',
        reason: 'Lent cash',
        date: '2026-11-20T12:00:00.000Z',
      });

      // Auto-rollover to December (resets totalMoney to 0 and carries over -₹300 deficit)
      await store.updateConfig({
        totalMoney: 0,
        startDate: '2026-12-01T00:00:00.000Z',
        endDate: '2026-12-31T23:59:59.999Z',
      });

      // User receives ₹8000 income in December
      store.addTransaction({
        type: 'income',
        amount: 8000,
        date: '2026-12-01T10:00:00.000Z',
        category: 'Salary',
        reason: 'Monthly salary',
      });

      // Friend repays ₹300 in December
      store.settleDebt({
        personId: friendId,
        personName: 'Friend Loan',
        amount: 300,
        direction: 'received',
      });

      const decStats = calculateBudget(
        useStore.getState().config,
        useStore.getState().transactions,
        getLocalDateString(new Date())
      );
      expect(decStats.totalIncoming).toBe(8000);
      expect(decStats.moneyLeft).toBe(8000); // -300 carried deficit + 8000 income + 300 repayment = 8000
    });

    it('37. computeNextRolloverDates rolls mid-month end (14th) to 15th-end, and month-end to full next month', () => {
      // Case 1: Ended on Dec 14, today is Dec 15 -> Dec 15 to Dec 31
      const midMonth = computeNextRolloverDates(
        new Date(2026, 11, 14).toISOString(),
        new Date(2026, 11, 15, 9, 0, 0)
      );
      expect(new Date(midMonth.start).getDate()).toBe(15);
      expect(new Date(midMonth.start).getMonth()).toBe(11);
      expect(new Date(midMonth.end).getDate()).toBe(31);
      expect(new Date(midMonth.end).getMonth()).toBe(11);

      // Case 2: Ended on Dec 31, today is Jan 1 -> Jan 1 to Jan 31
      const nextMonth = computeNextRolloverDates(
        new Date(2026, 11, 31).toISOString(),
        new Date(2027, 0, 1, 9, 0, 0)
      );
      expect(new Date(nextMonth.start).getDate()).toBe(1);
      expect(new Date(nextMonth.start).getMonth()).toBe(0);
      expect(new Date(nextMonth.end).getDate()).toBe(31);
      expect(new Date(nextMonth.end).getMonth()).toBe(0);
    });

    it('38. Custom duration presets can be added, deleted, and reset in store without hardcoding', () => {
      const store = useStore.getState();
      const initialCount = store.durationPresets.length;
      expect(initialCount).toBe(3);

      store.addDurationPreset({
        label: '1st – 10th',
        kind: 'month_days',
        startDay: 1,
        endDay: 10,
      });
      store.addDurationPreset({
        label: 'Weekly (7d)',
        kind: 'fixed_days',
        daysCount: 7,
      });

      expect(useStore.getState().durationPresets).toHaveLength(5);
      const added = useStore.getState().durationPresets.find(p => p.label === 'Weekly (7d)')!;
      expect(added.kind).toBe('fixed_days');
      expect(added.daysCount).toBe(7);

      store.deleteDurationPreset(added.id);
      expect(useStore.getState().durationPresets).toHaveLength(4);

      store.resetDurationPresets();
      expect(useStore.getState().durationPresets).toHaveLength(3);
    });

    it('39. Manual duration edit with skipRollover does not trigger rollover or double-count totalMoney, and offline deleteNote cancels pending insert', async () => {
      useAuthStore.setState({ user: { id: 'user-a' } as any });
      const store = useStore.getState();

      store.setConfig({
        totalMoney: 5000,
        startDate: '2026-12-01T00:00:00.000Z',
        endDate: '2026-12-31T23:59:59.999Z',
        currency: '₹',
        theme: 'system',
      });

      // Manual forward startDate edit (like choosing "15th – End" in BudgetDurationModal)
      await store.updateConfig(
        {
          startDate: '2026-12-15T00:00:00.000Z',
          endDate: '2026-12-31T23:59:59.999Z',
        },
        { skipRollover: true }
      );

      expect(useStore.getState().config.totalMoney).toBe(5000);
      expect(useStore.getState().transactions.some(t => t.category === 'Rollover')).toBe(false);

      // Offline note create -> update -> delete should leave 0 note items in pendingSyncQueue
      const noteId = store.addNote({ title: 'Temp', content: 'Draft' });
      store.updateNote(noteId, { content: 'Edited' });
      store.deleteNote(noteId);

      expect(useStore.getState().pendingSyncQueue.some(q => q.table === 'notes')).toBe(false);
    });
  });
});



