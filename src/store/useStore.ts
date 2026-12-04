import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { calculateBudget, type Transaction, type BudgetConfig } from '../features/budget/budgetEngine';
import type { CategoryMeta } from '../utils/categoryHelpers';
import { supabase } from '../lib/supabase';
import { useAuthStore } from './useAuthStore';
import { deleteReceipt } from '../lib/receiptStorage';
import { getIsOnline } from '../hooks/useNetworkStatus';

export interface SyncQueueItem {
  id: string;
  action: 'insert' | 'update' | 'delete';
  table: string;
  payload: any;
  match?: Record<string, any>;
  createdAt: number;
}

export interface Person {
  id: string;
  name: string;
  avatarUrl?: string;
  balance: number; // positive = they owe user (To Receive), negative = user owes them (To Give)
}

export type NoteColor = 'default' | 'amber' | 'blue' | 'emerald' | 'rose';

export interface Note {
  id: string;
  title: string;
  content: string;
  color: NoteColor;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DurationPreset {
  id: string;
  label: string;
  kind: 'month_days' | 'fixed_days';
  startDay?: number;       // 1..31 for 'month_days'
  endDay?: number | 'end'; // 1..31 or 'end' for 'month_days'
  daysCount?: number;      // >= 1 for 'fixed_days'
}

export const DEFAULT_DURATION_PRESETS: DurationPreset[] = [
  { id: 'preset-first-half', label: '1st – 14th', kind: 'month_days', startDay: 1, endDay: 14 },
  { id: 'preset-second-half', label: '15th – End', kind: 'month_days', startDay: 15, endDay: 'end' },
  { id: 'preset-full-month', label: 'Full Month', kind: 'month_days', startDay: 1, endDay: 'end' },
];

interface AppState {
  config: BudgetConfig;
  transactions: Transaction[];
  people: Person[];
  notes: Note[];
  durationPresets: DurationPreset[];
  pendingSyncQueue: SyncQueueItem[];
  customCategories: CategoryMeta[];
  customBillCategories?: CategoryMeta[];
  customIncomeCategories?: CategoryMeta[];
  hiddenCategories?: string[];
  categoryOrder?: string[];
  billCategoryOrder?: string[];
  incomeCategoryOrder?: string[];
  isHydrated: boolean; // true once Supabase data has been loaded for the current user
  
  // Custom Categories & Preferences actions
  addCustomCategory: (cat: CategoryMeta) => void;
  deleteCustomCategory: (name: string) => void;
  addCustomBillCategory: (cat: CategoryMeta) => void;
  deleteCustomBillCategory: (name: string) => void;
  addCustomIncomeCategory: (cat: CategoryMeta) => void;
  deleteCustomIncomeCategory: (name: string) => void;
  hideCategory: (name: string) => void;
  unhideCategory: (name: string) => void;
  reorderCategories: (newOrder: string[], type?: 'expense' | 'bill' | 'income') => void;
  
  // Actions
  setConfig: (config: BudgetConfig) => void;
  updateConfig: (partial: Partial<BudgetConfig>, options?: { skipRollover?: boolean }) => void;
  addTransaction: (transaction: Omit<Transaction, 'id'>) => void;
  updateTransaction: (id: string, updated: Partial<Omit<Transaction, 'id'>>) => void;
  deleteTransaction: (id: string) => void;

  // Offline sync queue actions
  enqueueSyncItem: (item: Omit<SyncQueueItem, 'createdAt'> & { createdAt?: number }) => void;
  removeFromSyncQueue: (ids: string[]) => void;
  clearPendingQueue: () => void;

  // People actions
  addPerson: (person: Omit<Person, 'id'>) => string;
  deletePerson: (id: string) => void;
  updatePersonBalance: (personId: string, amountChange: number) => void;

  // Standalone Notes actions (decoupled from budget & transactions)
  addNote: (note: { title: string; content: string; color?: NoteColor; isPinned?: boolean }) => string;
  updateNote: (id: string, updates: Partial<Pick<Note, 'title' | 'content' | 'color' | 'isPinned'>>) => void;
  deleteNote: (id: string) => void;
  togglePinNote: (id: string) => void;

  // Custom Budget Duration Presets
  addDurationPreset: (preset: Omit<DurationPreset, 'id'>) => void;
  deleteDurationPreset: (id: string) => void;
  resetDurationPresets: () => void;
  
  // High-level flows
  recordPersonTransaction: (params: {
    personId: string;
    personName: string;
    amount: number;
    direction: 'gave' | 'took' | 'bought_for_me';
    category?: string;
    reason: string;
    date?: string;
    note?: string;
    handleMode?: 'paid_back' | 'pay_later' | 'offset_debt';
    receiptId?: string;
  }) => void;
  
  settleDebt: (params: {
    personId: string;
    personName: string;
    amount: number;
    direction: 'received' | 'paid';
    note?: string;
    expenseCategory?: string;
    expenseReason?: string;
    settleTransactionId?: string;
    settleItems?: { id: string; amount: number; category?: string; reason?: string }[];
    settlementMethod?: 'cash' | 'offset_debt';
  }) => void;
  
  splitExpense: (params: {
    totalAmount: number;
    description: string;
    category?: string;
    date?: string;
    payerId: string; // 'user' or personId
    payerName?: string;
    splits: Array<{
      personId: string; // 'user' or personId
      personName: string;
      amount: number;
    }>;
    note?: string;
    receiptId?: string;
  }) => void;

  clearAllData: () => void;
  resetData: () => void;
  setHydrated: (value: boolean) => void;
}

export const getBudgetDatesForDate = (date: Date) => {
  const start = new Date(date.getFullYear(), date.getMonth(), 1).toISOString();
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0).toISOString();
  return { start, end };
};

export function calculatePersonBalance(personId: string, transactions: Transaction[]): number {
  const raw = transactions
    .filter(t => t.personId === personId && t.type === 'person')
    .reduce((sum, t) => sum + (t.direction === 'gave' ? t.amount : (t.direction === 'took' || t.direction === 'bought_for_me' ? -t.amount : 0)), 0);
  const rounded = Math.round(raw * 100) / 100;
  return Math.abs(rounded) < 0.005 ? 0 : rounded;
}

const { start: monthStart, end: monthEnd } = getBudgetDatesForDate(new Date());

// Safe UUID generation that works on mobile devices over non-HTTPS local IP addresses
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Empty defaults — no mock data
const defaultConfig: BudgetConfig = {
  totalMoney: 0,
  startDate: monthStart,
  endDate: monthEnd,
  currency: '₹',
  theme: 'system',
};

export const storePersistConfig = {
  name: 'pacewise-storage-v2',
  partialize: (state: AppState) => ({
    // Only persist data fields, NOT the isHydrated flag
    config: state.config,
    transactions: state.transactions,
    people: state.people,
    customCategories: state.customCategories,
    customBillCategories: state.customBillCategories,
    customIncomeCategories: state.customIncomeCategories,
    hiddenCategories: state.hiddenCategories,
    categoryOrder: state.categoryOrder,
    billCategoryOrder: state.billCategoryOrder,
    incomeCategoryOrder: state.incomeCategoryOrder,
    notes: state.notes || [],
    durationPresets: state.durationPresets || DEFAULT_DURATION_PRESETS,
    pendingSyncQueue: state.pendingSyncQueue || [],
  }),
};

function dispatchCloudSync(
  action: 'insert' | 'update' | 'delete',
  table: string,
  id: string,
  payload: any,
  match?: Record<string, any>
) {
  const isOnline = getIsOnline();
  if (!isOnline) {
    console.log(`[PaceWise Sync Queue] Offline: enqueueing ${action} on ${table} (${id})`);
    useStore.getState().enqueueSyncItem({ id, action, table, payload, match });
    return;
  }

  let req: PromiseLike<any>;
  if (action === 'insert') {
    req = supabase.from(table).insert(payload);
  } else if (action === 'update') {
    if (table === 'notes' && payload?.id && payload?.user_id) {
      req = supabase.from(table).upsert(payload, { onConflict: 'id' });
    } else {
      let q = supabase.from(table).update(payload);
      if (match) {
        for (const [k, v] of Object.entries(match)) {
          q = q.eq(k, v);
        }
      }
      req = q;
    }
  } else if (action === 'delete') {
    let q = supabase.from(table).delete();
    if (match) {
      for (const [k, v] of Object.entries(match)) {
        q = q.eq(k, v);
      }
    }
    req = q;
  } else {
    return;
  }

  Promise.resolve(req).then(({ error }: any) => {
    if (error) {
      console.warn(`[PaceWise DB] Failed online ${action} on ${table}, enqueuing for offline flush:`, error);
      useStore.getState().enqueueSyncItem({ id, action, table, payload, match });
    } else {
      console.log(`[PaceWise DB] Online ${action} on ${table} SUCCESS`);
    }
  }).catch((err: any) => {
    console.warn(`[PaceWise DB] Network exception on ${action} on ${table}, enqueuing for offline flush:`, err);
    useStore.getState().enqueueSyncItem({ id, action, table, payload, match });
  });
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      config: defaultConfig,
      transactions: [],
      people: [],
      notes: [],
      durationPresets: DEFAULT_DURATION_PRESETS,
      pendingSyncQueue: [],
      customCategories: [],
      customBillCategories: [],
      customIncomeCategories: [],
      hiddenCategories: [],
      categoryOrder: [],
      billCategoryOrder: [],
      incomeCategoryOrder: [],
      isHydrated: false,

      enqueueSyncItem: (item) => set((state) => {
        const queue = state.pendingSyncQueue || [];
        const existingIdx = queue.findIndex(q => q.id === item.id && q.action === item.action && q.table === item.table);
        const newItem: SyncQueueItem = {
          ...item,
          createdAt: item.createdAt || Date.now(),
        };
        if (existingIdx !== -1) {
          const updated = [...queue];
          updated[existingIdx] = newItem;
          return { pendingSyncQueue: updated };
        }
        return { pendingSyncQueue: [...queue, newItem] };
      }),

      removeFromSyncQueue: (ids) => set((state) => ({
        pendingSyncQueue: (state.pendingSyncQueue || []).filter((q) => !ids.includes(q.id)),
      })),

      clearPendingQueue: () => set({ pendingSyncQueue: [] }),

      addCustomCategory: (cat) => set((state) => {
        const exists = state.customCategories.some(c => c.name.toLowerCase() === cat.name.toLowerCase());
        if (exists) return state;
        return { customCategories: [...state.customCategories, cat] };
      }),

      deleteCustomCategory: (name) => set((state) => ({
        customCategories: state.customCategories.filter(c => c.name.toLowerCase() !== name.toLowerCase()),
        categoryOrder: (state.categoryOrder || []).filter(c => c.toLowerCase() !== name.toLowerCase()),
      })),

      addCustomBillCategory: (cat) => set((state) => {
        const currentList = state.customBillCategories || [];
        const exists = currentList.some(c => c.name.toLowerCase() === cat.name.toLowerCase());
        if (exists) return state;
        return { customBillCategories: [...currentList, cat] };
      }),

      deleteCustomBillCategory: (name) => set((state) => ({
        customBillCategories: (state.customBillCategories || []).filter(c => c.name.toLowerCase() !== name.toLowerCase()),
        billCategoryOrder: (state.billCategoryOrder || []).filter(c => c.toLowerCase() !== name.toLowerCase()),
      })),

      addCustomIncomeCategory: (cat) => set((state) => {
        const currentList = state.customIncomeCategories || [];
        const exists = currentList.some(c => c.name.toLowerCase() === cat.name.toLowerCase());
        if (exists) return state;
        return { customIncomeCategories: [...currentList, cat] };
      }),

      deleteCustomIncomeCategory: (name) => set((state) => ({
        customIncomeCategories: (state.customIncomeCategories || []).filter(c => c.name.toLowerCase() !== name.toLowerCase()),
        incomeCategoryOrder: (state.incomeCategoryOrder || []).filter(c => c.toLowerCase() !== name.toLowerCase()),
      })),

      hideCategory: (name) => set((state) => {
        const trimmed = name.trim();
        const current = state.hiddenCategories || [];
        if (current.some(h => h.toLowerCase() === trimmed.toLowerCase())) return state;
        return { hiddenCategories: [...current, trimmed] };
      }),

      unhideCategory: (name) => set((state) => {
        const trimmed = name.trim().toLowerCase();
        return { hiddenCategories: (state.hiddenCategories || []).filter(h => h.toLowerCase() !== trimmed) };
      }),

      reorderCategories: (newOrder, type = 'expense') => set(() => {
        if (type === 'bill') {
          return { billCategoryOrder: newOrder };
        }
        if (type === 'income') {
          return { incomeCategoryOrder: newOrder };
        }
        return { categoryOrder: newOrder };
      }),

      setConfig: (config) => set({ config }),
      
      updateConfig: async (partial, options) => {
        const oldConfig = useStore.getState().config;
        const oldTransactions = useStore.getState().transactions;
        const startOfDayTime = (d: string | Date) => {
          const dt = new Date(d);
          dt.setHours(0, 0, 0, 0);
          return dt.getTime();
        };
        const isNewMonth =
          !options?.skipRollover &&
          partial.startDate &&
          startOfDayTime(partial.startDate) > startOfDayTime(oldConfig.startDate);
        
        let rolloverTx: Omit<Transaction, 'id'> | null = null;
        
        if (isNewMonth) {
          const finalStats = calculateBudget(oldConfig, oldTransactions, oldConfig.endDate);
          const unusedAmount = Math.round(finalStats.moneyLeft * 100) / 100;
          
          if (unusedAmount > 0.005) {
            rolloverTx = {
              type: 'income',
              amount: unusedAmount,
              date: partial.startDate!, 
              category: 'Rollover',
              reason: 'Rollover from previous month',
              source: 'other',
            };
          } else if (unusedAmount < -0.005) {
            rolloverTx = {
              type: 'expense',
              amount: Math.abs(unusedAmount),
              date: partial.startDate!,
              category: 'Rollover',
              reason: 'Deficit carried over from previous month',
            };
          }
        }

        set((state) => ({
          config: { ...state.config, ...partial }
        }));
        
        if (rolloverTx) {
          useStore.getState().addTransaction(rolloverTx);
        }
        
        const user = useAuthStore.getState().user;
        console.log('[PaceWise DB] Current user for updateConfig:', user?.id);

        if (!user?.id) {
          console.error('[PaceWise DB] ERROR: Cannot update budget config, user is not authenticated.');
          return;
        }

        const newConfig = useStore.getState().config;
        console.log('[PaceWise DB] Saving budget...');
        console.log('[PaceWise DB] Budget payload:', newConfig);

        const payload = {
          user_id: user.id,
          total_money: newConfig.totalMoney,
          start_date: newConfig.startDate,
          end_date: newConfig.endDate,
          currency: newConfig.currency,
          theme: newConfig.theme,
          updated_at: new Date().toISOString(),
        };

        if (!getIsOnline()) {
          console.log('[PaceWise Sync Queue] Offline: enqueueing budget config update');
          get().enqueueSyncItem({
            id: `config_${user.id}`,
            action: 'update',
            table: 'budget_configs',
            payload,
            match: { user_id: user.id },
          });
          return;
        }

        try {
          // Manual UPSERT since user_id is not uniquely constrained in DB
          const { data: existing } = await supabase
            .from('budget_configs')
            .select('id')
            .eq('user_id', user.id)
            .maybeSingle();

          if (existing) {
            const { error } = await supabase.from('budget_configs').update(payload).eq('user_id', user.id);
            if (error) throw error;
            console.log('[PaceWise DB] Budget save SUCCESS (updated)');
          } else {
            const { error } = await supabase.from('budget_configs').insert(payload);
            if (error) throw error;
            console.log('[PaceWise DB] Budget save SUCCESS (inserted)');
          }
        } catch (error: any) {
          console.warn('[PaceWise DB] Failed to save budget config online, enqueuing for offline flush:', error);
          get().enqueueSyncItem({
            id: `config_${user.id}`,
            action: 'update',
            table: 'budget_configs',
            payload,
            match: { user_id: user.id },
          });
        }
      },
      
      addTransaction: (transaction) => {
        const id = generateId();
        const newTx = { ...transaction, id };
        set((state) => ({
          transactions: [newTx, ...state.transactions]
        }));

        const user = useAuthStore.getState().user;
        console.log('[PaceWise DB] Current user for addTransaction:', user?.id);

        if (!user?.id) {
          console.error('[PaceWise DB] ERROR: Cannot add transaction, user is not authenticated.');
          return;
        }

        console.log('[PaceWise DB] Saving transaction...', newTx);

        const payload = {
          id,
          user_id: user.id,
          type: newTx.type,
          amount: newTx.amount,
          date: newTx.date,
          category: newTx.category,
          reason: newTx.reason,
          source: newTx.source,
          person_id: newTx.personId,
          person_name: newTx.personName,
          direction: newTx.direction,
          is_settlement: newTx.isSettlement,
          payment_method: newTx.paymentMethod,
          note: newTx.note,
        };

        dispatchCloudSync('insert', 'transactions', id, payload);
      },

      updateTransaction: (id, updated) => {
        const state = useStore.getState();
        const oldTx = state.transactions.find(t => t.id === id);
        const newTransactions = state.transactions.map((t) =>
          t.id === id ? { ...t, ...updated } : t
        );

        // Recalculate balances for any affected personId
        const affectedPersonIds = new Set<string>();
        if (oldTx?.personId) affectedPersonIds.add(oldTx.personId);
        if (updated.personId) affectedPersonIds.add(updated.personId);

        let newPeople = state.people;
        if (affectedPersonIds.size > 0) {
          newPeople = state.people.map(p => {
            if (affectedPersonIds.has(p.id)) {
              return { ...p, balance: calculatePersonBalance(p.id, newTransactions) };
            }
            return p;
          });

          const userId = useAuthStore.getState().user?.id;
          if (userId) {
            affectedPersonIds.forEach(pId => {
              const b = calculatePersonBalance(pId, newTransactions);
              dispatchCloudSync(
                'update',
                'people',
                `person_bal_${pId}`,
                { balance: b, updated_at: new Date().toISOString() },
                { id: pId, user_id: userId }
              );
            });
          }
        }

        set({
          transactions: newTransactions,
          people: newPeople,
        });

        const user = useAuthStore.getState().user;
        if (!user?.id) return;

        const payload: Record<string, any> = {};
        if (updated.type !== undefined) payload.type = updated.type;
        if (updated.amount !== undefined) payload.amount = updated.amount;
        if (updated.date !== undefined) payload.date = updated.date;
        if (updated.category !== undefined) payload.category = updated.category;
        if (updated.reason !== undefined) payload.reason = updated.reason;
        if (updated.source !== undefined) payload.source = updated.source;
        if (updated.personId !== undefined) payload.person_id = updated.personId;
        if (updated.personName !== undefined) payload.person_name = updated.personName;
        if (updated.direction !== undefined) payload.direction = updated.direction;
        if (updated.isSettlement !== undefined) payload.is_settlement = updated.isSettlement;
        if (updated.paymentMethod !== undefined) payload.payment_method = updated.paymentMethod;
        if (updated.note !== undefined) payload.note = updated.note;
        if (updated.receiptId !== undefined) {
          // Receipts and photos are 100% strictly local and never uploaded to remote DB
          if (oldTx?.receiptId && oldTx.receiptId !== updated.receiptId && !updated.receiptId) {
            deleteReceipt(oldTx.receiptId);
          }
        }

        // Only dispatch cloud sync if actual remote database columns changed
        if (Object.keys(payload).length > 0) {
          dispatchCloudSync('update', 'transactions', id, payload, { id, user_id: user.id });
        }
      },

      deleteTransaction: (id) => {
        const state = useStore.getState();
        const targetTx = state.transactions.find(t => t.id === id);
        const newTransactions = state.transactions.filter(t => t.id !== id);

        if (targetTx?.receiptId) {
          deleteReceipt(targetTx.receiptId);
        }

        let newPeople = state.people;
        if (targetTx?.personId) {
          const newBalance = calculatePersonBalance(targetTx.personId, newTransactions);
          newPeople = state.people.map(p => p.id === targetTx.personId ? { ...p, balance: newBalance } : p);

          const userId = useAuthStore.getState().user?.id;
          if (userId) {
            dispatchCloudSync(
              'update',
              'people',
              `person_bal_${targetTx.personId}`,
              { balance: newBalance, updated_at: new Date().toISOString() },
              { id: targetTx.personId, user_id: userId }
            );
          }
        }

        set({
          transactions: newTransactions,
          people: newPeople,
        });

        const user = useAuthStore.getState().user;
        console.log('[PaceWise DB] Current user for deleteTransaction:', user?.id);

        if (!user?.id) {
          console.error('[PaceWise DB] ERROR: Cannot delete transaction, user is not authenticated.');
          return;
        }

        console.log(`[PaceWise DB] Deleting transaction ${id}...`);

        // If this item was only created offline and pending insertion in queue, simply remove the pending insert!
        const pendingInsert = (state.pendingSyncQueue || []).find(q => q.id === id && q.action === 'insert');
        if (pendingInsert) {
          state.removeFromSyncQueue([id]);
          return;
        }

        dispatchCloudSync('delete', 'transactions', id, {}, { id, user_id: user.id });
      },
      
      addPerson: (person) => {
        const id = generateId();
        const newPerson = { ...person, id };
        set((state) => ({
          people: [...state.people, newPerson]
        }));
        
        const user = useAuthStore.getState().user;
        console.log('[PaceWise DB] Current user for addPerson:', user?.id);

        if (!user?.id) {
          console.error('[PaceWise DB] ERROR: Cannot add person, user is not authenticated.');
          return id;
        }

        console.log('[PaceWise DB] Saving person...', newPerson);

        const payload = {
          id,
          user_id: user.id,
          name: newPerson.name,
          avatar_url: newPerson.avatarUrl,
          balance: newPerson.balance,
        };
        dispatchCloudSync('insert', 'people', id, payload);
        
        return id;
      },

      deletePerson: (id) => {
        set((state) => ({
          people: state.people.filter(p => p.id !== id),
          transactions: state.transactions.filter(t => t.personId !== id)
        }));
        
        const user = useAuthStore.getState().user;
        console.log('[PaceWise DB] Current user for deletePerson:', user?.id);

        if (!user?.id) {
          console.error('[PaceWise DB] ERROR: Cannot delete person, user is not authenticated.');
          return;
        }

        console.log(`[PaceWise DB] Deleting person ${id} and cascading associated transactions...`);

        // Cascade delete person transactions first, then delete person sequentially
        dispatchCloudSync('delete', 'transactions', `cascade_person_${id}`, {}, { person_id: id, user_id: user.id });
        dispatchCloudSync('delete', 'people', id, {}, { id, user_id: user.id });
      },

      updatePersonBalance: (personId, amountChange) => {
        set((state) => ({
          people: state.people.map(p => 
            p.id === personId ? { ...p, balance: p.balance + amountChange } : p
          )
        }));
        
        const userId = useAuthStore.getState().user?.id;
        if (userId) {
          const person = useStore.getState().people.find(p => p.id === personId);
          if (person) {
            dispatchCloudSync(
              'update',
              'people',
              `person_bal_${personId}`,
              { balance: person.balance, updated_at: new Date().toISOString() },
              { id: personId, user_id: userId }
            );
          }
        }
      },

      recordPersonTransaction: ({ personId, personName, amount, direction, category, reason, date, note, handleMode, receiptId }: { 
        personId: string, 
        personName: string, 
        amount: number, 
        direction: 'gave' | 'took' | 'bought_for_me', 
        category?: string, 
        reason: string, 
        date?: string, 
        note?: string,
        handleMode?: 'paid_back' | 'pay_later' | 'offset_debt',
        receiptId?: string
      }) => {
        const txId = generateId();
        const txDate = date || new Date().toISOString();

        if (direction === 'bought_for_me' && handleMode === 'paid_back') {
          const expenseTx: Transaction = {
            id: txId,
            type: 'expense',
            amount,
            date: txDate,
            category: category || 'General',
            reason: reason || `Paid for me by ${personName}`,
            personId,
            personName,
            note,
            receiptId: receiptId || undefined
          };

          const state = useStore.getState();
          const newTransactions = [expenseTx, ...state.transactions];
          const newBalance = calculatePersonBalance(personId, newTransactions);

          set({
            people: state.people.map(p => 
              p.id === personId ? { ...p, balance: newBalance } : p
            ),
            transactions: newTransactions
          });

          const userId = useAuthStore.getState().user?.id;
          if (userId) {
            dispatchCloudSync('insert', 'transactions', expenseTx.id, {
              id: expenseTx.id,
              user_id: userId,
              type: 'expense',
              amount: expenseTx.amount,
              date: expenseTx.date,
              category: expenseTx.category,
              reason: expenseTx.reason,
              person_id: expenseTx.personId,
              person_name: expenseTx.personName,
              note: expenseTx.note,
            });
          }
          return;
        }

        const isOffsetDebt = direction === 'bought_for_me' && handleMode === 'offset_debt';

        const newTx: Transaction = {
          id: txId,
          type: 'person',
          amount,
          date: txDate,
          category: category || 'General',
          reason: reason || `Paid for me by ${personName}`,
          personId,
          personName,
          direction,
          status: direction === 'bought_for_me' ? (isOffsetDebt ? 'settled' : 'unsettled') : undefined,
          note,
          receiptId: receiptId || undefined
        };

        let expenseTx: Transaction | null = null;
        if (isOffsetDebt) {
          expenseTx = {
            id: generateId(),
            type: 'expense',
            amount,
            date: txDate,
            category: category || 'General',
            reason: reason || `Paid for me by ${personName}`,
            personId,
            personName,
            note,
            receiptId: receiptId || undefined
          };
        }

        const state = useStore.getState();
        let newTransactions = [newTx, ...state.transactions];
        if (expenseTx) {
          newTransactions = [expenseTx, ...newTransactions];
        }
        const newBalance = calculatePersonBalance(personId, newTransactions);

        set({
          people: state.people.map(p => 
            p.id === personId ? { ...p, balance: newBalance } : p
          ),
          transactions: newTransactions
        });

        const userId = useAuthStore.getState().user?.id;
        if (userId) {
          dispatchCloudSync(
            'update',
            'people',
            `person_bal_${personId}`,
            { balance: newBalance, updated_at: new Date().toISOString() },
            { id: personId, user_id: userId }
          );

          dispatchCloudSync('insert', 'transactions', txId, {
            id: txId,
            user_id: userId,
            type: 'person',
            amount,
            date: txDate,
            category: newTx.category || 'People',
            reason: newTx.reason,
            person_id: personId,
            person_name: personName,
            direction,
            status: newTx.status,
            note,
          });

          if (expenseTx) {
            dispatchCloudSync('insert', 'transactions', expenseTx.id, {
              id: expenseTx.id,
              user_id: userId,
              type: 'expense',
              amount: expenseTx.amount,
              date: expenseTx.date,
              category: expenseTx.category,
              reason: expenseTx.reason,
              person_id: expenseTx.personId,
              person_name: expenseTx.personName,
              note: expenseTx.note,
            });
          }
        }
      },

      settleDebt: ({ personId, personName, amount, direction, note, expenseCategory, expenseReason, settleTransactionId, settleItems, settlementMethod }) => {
        const state = useStore.getState();
        const txDate = new Date().toISOString();
        const txId = generateId();

        const isOffsetDebtSettlement = settlementMethod === 'offset_debt';

        const expenseTxs: Transaction[] = [];
        const targetIdsToSettle = new Set<string>();

        if (settleItems && settleItems.length > 0) {
          for (const item of settleItems) {
            targetIdsToSettle.add(item.id);
            expenseTxs.push({
              id: generateId(),
              type: 'expense',
              amount: item.amount,
              date: txDate,
              category: item.category || expenseCategory || 'General',
              reason: item.reason ? `Settled purchase: ${item.reason}` : (expenseReason || `Settled purchase for ${personName}`),
              personId,
              personName,
              note: note || undefined,
            });
          }
        } else if (expenseCategory) {
          expenseTxs.push({
            id: generateId(),
            type: 'expense',
            amount,
            date: txDate,
            category: expenseCategory,
            reason: expenseReason || `Settled expense for ${personName}`,
            personId,
            personName,
            note: note || undefined,
          });
          if (settleTransactionId) {
            targetIdsToSettle.add(settleTransactionId);
          }
        } else if (settleTransactionId) {
          const targetTx = state.transactions.find(tx => tx.id === settleTransactionId);
          if (targetTx && targetTx.direction === 'bought_for_me') {
            targetIdsToSettle.add(settleTransactionId);
            expenseTxs.push({
              id: generateId(),
              type: 'expense',
              amount: targetTx.amount,
              date: txDate,
              category: targetTx.category || 'General',
              reason: targetTx.reason ? `Settled purchase: ${targetTx.reason}` : `Settled purchase for ${personName}`,
              personId,
              personName,
              note: note || undefined,
            });
          }
        } else {
          // Full / General settlement: Mark all unsettled bought_for_me transactions for this person as settled
          const personUnsettledBought = state.transactions.filter(
            t => t.personId === personId && t.direction === 'bought_for_me' && t.status !== 'settled'
          );
          const currentPersonBalance = Math.abs(state.people.find(p => p.id === personId)?.balance || 0);
          const isFullPersonSettlement = amount >= currentPersonBalance || currentPersonBalance === 0;
          if (isFullPersonSettlement && personUnsettledBought.length > 0) {
            for (const item of personUnsettledBought) {
              targetIdsToSettle.add(item.id);
              expenseTxs.push({
                id: generateId(),
                type: 'expense',
                amount: item.amount,
                date: txDate,
                category: item.category || 'General',
                reason: item.reason ? `Settled purchase: ${item.reason}` : `Settled purchase for ${personName}`,
                personId,
                personName,
                note: note || undefined,
              });
            }
          }
        }

        const settledBoughtSum = expenseTxs.reduce((sum, item) => sum + item.amount, 0);
        const hasBoughtSettlement = settledBoughtSum > 0 || isOffsetDebtSettlement || !!expenseCategory || (!!settleItems && settleItems.length > 0);

        let newTx: Transaction | null = null;
        let secondaryTx: Transaction | null = null;

        if (isOffsetDebtSettlement) {
          // Informational audit-trail transaction for offset debt settlements
          newTx = {
            id: txId,
            type: 'person',
            amount,
            category: 'Settlement',
            reason: note ? `Settled via debt offset: ${note}` : `Settled via debt offset with ${personName}`,
            personId,
            personName,
            direction: 'offset_debt',
            isSettlement: true,
            isBoughtForMeSettlement: true,
            date: txDate,
            note
          };
        } else {
          const txDirection = direction === 'received' ? 'took' : 'gave';
          const txReason = direction === 'received' 
            ? `Received settlement from ${personName}` 
            : `Paid settlement to ${personName}`;

          if (direction === 'paid' && settledBoughtSum > 0 && amount > settledBoughtSum) {
            // Mixed settlement: User paid both bought_for_me purchases AND cash loan
            const cashLoanAmount = amount - settledBoughtSum;
            newTx = {
              id: txId,
              type: 'person',
              amount: cashLoanAmount,
              category: 'Settlement',
              reason: txReason,
              personId,
              personName,
              direction: 'gave',
              isSettlement: true,
              isBoughtForMeSettlement: false,
              date: txDate,
              note
            };
            secondaryTx = {
              id: generateId(),
              type: 'person',
              amount: settledBoughtSum,
              category: 'Settlement',
              reason: `Paid settlement for purchases to ${personName}`,
              personId,
              personName,
              direction: 'gave',
              isSettlement: true,
              isBoughtForMeSettlement: true,
              date: txDate,
              note
            };
          } else {
            const isFullBoughtSettlement = direction === 'paid' && hasBoughtSettlement;
            newTx = {
              id: txId,
              type: 'person',
              amount,
              category: 'Settlement',
              reason: txReason,
              personId,
              personName,
              direction: txDirection,
              isSettlement: true,
              isBoughtForMeSettlement: isFullBoughtSettlement,
              date: txDate,
              note
            };
          }
        }

        let newTransactions = state.transactions;
        if (newTx) {
          newTransactions = [newTx, ...newTransactions];
        }
        if (secondaryTx) {
          newTransactions = [secondaryTx, ...newTransactions];
        }
        if (expenseTxs.length > 0) {
          newTransactions = [...expenseTxs, ...newTransactions];
        }

        if (targetIdsToSettle.size > 0) {
          newTransactions = newTransactions.map(tx => 
            targetIdsToSettle.has(tx.id) ? { ...tx, status: 'settled' } : tx
          );
        }

        const newBalance = calculatePersonBalance(personId, newTransactions);

        set({
          people: state.people.map(p => 
            p.id === personId ? { ...p, balance: newBalance } : p
          ),
          transactions: newTransactions
        });

        const user = useAuthStore.getState().user;
        console.log('[PaceWise DB] Current user for settleDebt:', user?.id);

        if (!user?.id) {
          console.error('[PaceWise DB] ERROR: Cannot settle debt, user is not authenticated.');
          return;
        }

        dispatchCloudSync(
          'update',
          'people',
          `person_bal_${personId}`,
          { balance: newBalance, updated_at: new Date().toISOString() },
          { id: personId, user_id: user.id }
        );

        if (newTx) {
          dispatchCloudSync('insert', 'transactions', newTx.id, {
            id: newTx.id,
            user_id: user.id,
            type: 'person',
            amount: newTx.amount,
            date: txDate,
            category: 'Settlement',
            reason: newTx.reason,
            person_id: personId,
            person_name: personName,
            direction: newTx.direction,
            is_settlement: true,
            is_bought_for_me_settlement: newTx.isBoughtForMeSettlement,
            note,
          });
        }

        if (secondaryTx) {
          dispatchCloudSync('insert', 'transactions', secondaryTx.id, {
            id: secondaryTx.id,
            user_id: user.id,
            type: 'person',
            amount: secondaryTx.amount,
            date: txDate,
            category: 'Settlement',
            reason: secondaryTx.reason,
            person_id: personId,
            person_name: personName,
            direction: secondaryTx.direction,
            is_settlement: true,
            is_bought_for_me_settlement: secondaryTx.isBoughtForMeSettlement,
            note,
          });
        }

        if (targetIdsToSettle.size > 0) {
          for (const sId of targetIdsToSettle) {
            dispatchCloudSync(
              'update',
              'transactions',
              `settled_${sId}`,
              { status: 'settled' },
              { id: sId, user_id: user.id }
            );
          }
        }

        if (expenseTxs.length > 0) {
          for (const expTx of expenseTxs) {
            dispatchCloudSync('insert', 'transactions', expTx.id, {
              id: expTx.id,
              user_id: user.id,
              type: 'expense',
              amount: expTx.amount,
              date: expTx.date,
              category: expTx.category,
              reason: expTx.reason,
              person_id: expTx.personId,
              person_name: expTx.personName,
            });
          }
        }
      },

      splitExpense: ({
        totalAmount: _totalAmount,
        description,
        category,
        date,
        payerId,
        payerName,
        splits,
        note,
        receiptId
      }) => {
        const state = useStore.getState();
        const txDate = date || new Date().toISOString();
        const cat = category || 'General';
        const user = useAuthStore.getState().user;

        const newTxs: Transaction[] = [];
        const affectedPersonIds = new Set<string>();

        const isUserPayer = payerId === 'user';

        if (isUserPayer) {
          // User paid the full bill:
          // 1. User's own share -> Discretionary expense affecting user's daily budget
          // 2. Friends' shares -> Lent loans ("gave") that friends owe back
          for (const split of splits) {
            if (split.amount <= 0) continue;

            if (split.personId === 'user') {
              const expTx: Transaction = {
                id: generateId(),
                type: 'expense',
                amount: split.amount,
                date: txDate,
                category: cat,
                reason: description ? `Split: ${description}` : 'Split expense share',
                note: note || undefined,
                receiptId: receiptId || undefined
              };
              newTxs.push(expTx);
            } else {
              affectedPersonIds.add(split.personId);
              const lentTx: Transaction = {
                id: generateId(),
                type: 'person',
                amount: split.amount,
                date: txDate,
                category: cat,
                reason: description ? `Split (${description})` : 'Split expense share',
                personId: split.personId,
                personName: split.personName,
                direction: 'gave',
                note: note || undefined,
                receiptId: receiptId || undefined
              };
              newTxs.push(lentTx);
            }
          }
        } else {
          // A friend paid (payerId !== 'user'):
          // User owes this friend for the user's portion of the bill -> 'bought_for_me'
          const userSplit = splits.find(s => s.personId === 'user');
          if (userSplit && userSplit.amount > 0) {
            affectedPersonIds.add(payerId);
            const boughtTx: Transaction = {
              id: generateId(),
              type: 'person',
              amount: userSplit.amount,
              date: txDate,
              category: cat,
              reason: description ? `Split (${description}): paid by ${payerName || 'Friend'}` : `Split share paid by ${payerName || 'Friend'}`,
              personId: payerId,
              personName: payerName || 'Friend',
              direction: 'bought_for_me',
              status: 'unsettled',
              note: note || undefined,
              receiptId: receiptId || undefined
            };
            newTxs.push(boughtTx);
          }
        }

        if (newTxs.length === 0) return;

        const newTransactions = [...newTxs, ...state.transactions];

        // Recalculate balances for all affected people
        const updatedPeople = state.people.map(p => {
          if (affectedPersonIds.has(p.id)) {
            return {
              ...p,
              balance: calculatePersonBalance(p.id, newTransactions)
            };
          }
          return p;
        });

        set({
          people: updatedPeople,
          transactions: newTransactions
        });

        // Cloud sync
        if (user?.id) {
          for (const tx of newTxs) {
            dispatchCloudSync('insert', 'transactions', tx.id, {
              id: tx.id,
              user_id: user.id,
              type: tx.type,
              amount: tx.amount,
              date: tx.date,
              category: tx.category,
              reason: tx.reason,
              person_id: tx.personId,
              person_name: tx.personName,
              direction: tx.direction,
              status: tx.status,
              note: tx.note,
              receipt_id: tx.receiptId
            });
          }

          for (const pId of affectedPersonIds) {
            const p = updatedPeople.find(person => person.id === pId);
            if (p) {
              dispatchCloudSync(
                'update',
                'people',
                `person_bal_${pId}`,
                { balance: p.balance, updated_at: new Date().toISOString() },
                { id: pId, user_id: user.id }
              );
            }
          }
        }
      },
      
      addNote: (noteInput) => {
        const user = useAuthStore.getState().user;
        const id = generateId();
        const now = new Date().toISOString();
        const newNote: Note = {
          id,
          title: noteInput.title.trim(),
          content: noteInput.content,
          color: noteInput.color || 'default',
          isPinned: !!noteInput.isPinned,
          createdAt: now,
          updatedAt: now,
        };

        set((state) => ({
          notes: [newNote, ...(state.notes || [])],
        }));

        if (user?.id) {
          dispatchCloudSync('insert', 'notes', id, {
            id,
            user_id: user.id,
            title: newNote.title,
            content: newNote.content,
            color: newNote.color,
            is_pinned: newNote.isPinned,
            created_at: newNote.createdAt,
            updated_at: newNote.updatedAt,
          });
        }

        return id;
      },

      updateNote: (id, updates) => {
        const user = useAuthStore.getState().user;
        const now = new Date().toISOString();

        set((state) => ({
          notes: (state.notes || []).map((n) =>
            n.id === id
              ? {
                  ...n,
                  ...updates,
                  title: updates.title !== undefined ? updates.title.trim() : n.title,
                  updatedAt: now,
                }
              : n
          ),
        }));

        const updatedNote = (get().notes || []).find((n) => n.id === id);
        if (user?.id && updatedNote) {
          dispatchCloudSync(
            'update',
            'notes',
            `note_upd_${id}`,
            {
              id: updatedNote.id,
              user_id: user.id,
              title: updatedNote.title,
              content: updatedNote.content,
              color: updatedNote.color,
              is_pinned: updatedNote.isPinned,
              created_at: updatedNote.createdAt,
              updated_at: updatedNote.updatedAt,
            },
            {
              id,
              user_id: user.id,
            }
          );
        }
      },

      deleteNote: (id) => {
        const user = useAuthStore.getState().user;
        const queue = get().pendingSyncQueue || [];
        const hasPendingInsert = queue.some(
          (q) => q.table === 'notes' && q.action === 'insert' && q.id === id
        );

        set((state) => ({
          notes: (state.notes || []).filter((n) => n.id !== id),
          pendingSyncQueue: hasPendingInsert
            ? (state.pendingSyncQueue || []).filter(
                (q) => !(q.table === 'notes' && (q.id === id || q.id === `note_upd_${id}`))
              )
            : state.pendingSyncQueue,
        }));

        if (user?.id && !hasPendingInsert) {
          dispatchCloudSync('delete', 'notes', id, null, { id, user_id: user.id });
        }
      },

      togglePinNote: (id) => {
        const target = (get().notes || []).find((n) => n.id === id);
        if (!target) return;
        get().updateNote(id, { isPinned: !target.isPinned });
      },

      addDurationPreset: (preset) => set((state) => ({
        durationPresets: [
          ...(state.durationPresets || DEFAULT_DURATION_PRESETS),
          { ...preset, id: generateId() },
        ],
      })),

      deleteDurationPreset: (id) => set((state) => ({
        durationPresets: (state.durationPresets || DEFAULT_DURATION_PRESETS).filter((p) => p.id !== id),
      })),

      resetDurationPresets: () => set({ durationPresets: DEFAULT_DURATION_PRESETS }),

      clearAllData: () => set({
        config: {
          totalMoney: 0,
          startDate: monthStart,
          endDate: monthEnd,
          currency: '₹',
          theme: 'system',
        },
        transactions: [],
        people: [],
        notes: [],
        pendingSyncQueue: [],
        customCategories: [],
        customBillCategories: [],
        customIncomeCategories: [],
        hiddenCategories: [],
        categoryOrder: [],
        billCategoryOrder: [],
        incomeCategoryOrder: [],
        isHydrated: false,
      }),

      resetData: () => set({ 
        config: defaultConfig, 
        transactions: [], 
        people: [],
        notes: [],
        pendingSyncQueue: [],
        customCategories: [],
        customBillCategories: [],
        customIncomeCategories: [],
        hiddenCategories: [],
        categoryOrder: [],
        billCategoryOrder: [],
        incomeCategoryOrder: [],
        isHydrated: false,
      }),

      setHydrated: (value) => set({ isHydrated: value }),
    }),
    storePersistConfig
  )
);
