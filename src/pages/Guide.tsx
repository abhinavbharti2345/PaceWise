import { useState, useMemo } from 'react';
import { 
  BookOpen, 
  Compass, 
  CreditCard, 
  Calendar, 
  Sparkles, 
  ChevronDown, 
  ChevronUp, 
  Search, 
  HelpCircle, 
  Zap, 
  Receipt, 
  Tag, 
  Calculator,
  Gauge,
  Users,
  PieChart,
  Cloud,
  X,
  Flame
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { cn } from '../utils/cn';
import { Link } from 'react-router-dom';

interface GuideCard {
  title: string;
  description: string;
  formula?: string;
  badge?: string;
  badgeColor?: string;
  details?: string[];
}

interface GuideSection {
  id: string;
  category: 'pacing' | 'effective' | 'groups' | 'insights' | 'bills' | 'people' | 'categories' | 'sync' | 'budget';
  title: string;
  subtitle: string;
  icon: any;
  badge: string;
  summary: string;
  cards: GuideCard[];
  proTip?: string;
  keywords: string[];
}

interface FaqItem {
  question: string;
  answer: string;
  category: 'pacing' | 'effective' | 'groups' | 'insights' | 'bills' | 'people' | 'categories' | 'sync' | 'budget';
  keywords: string[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'pacing',
    category: 'pacing',
    title: '1. Dynamic Pacing Engine & /d Boost',
    subtitle: 'Daily burn rate, self-healing budgets, and surplus rollover',
    icon: Zap,
    badge: 'Core Engine',
    summary: 'PaceWise rejects rigid static budgets. Instead, it continuously calculates your live sustainable speed and automatically rewards under-spending with a daily pacing boost.',
    keywords: ['pacing', 'boost', '/d boost', 'daily allowance', 'safe-to-spend', 'carry forward', 'speedometer', 'ahead of pace', 'slow down', 'buffer days', 'burn rate'],
    cards: [
      {
        title: 'Daily Pacing Boost (/d Boost)',
        description: 'When you spend less than your daily allowance on day 1, the unspent surplus is not locked away—it rolls forward into your accumulated Carry Forward savings pool, boosting your subsequent days\' available spending rate.',
        badge: 'Surplus Roll',
        formula: "Today's Safe-to-Spend = Daily Base Allowance + Accumulated Carry Forward",
        details: [
          'Under-spending on earlier days gives you extra daily firepower later.',
          'Spending more on a weekend triggers automatic redistribution across remaining days.',
          'Zero guilt: the engine self-heals by smoothly adjusting your future pacing.'
        ]
      },
      {
        title: 'Base Daily vs Sustainable Live Pace',
        description: 'PaceWise monitors two distinct pacing metrics to give you a complete picture of your financial trajectory.',
        badge: 'Pacing Metric',
        formula: 'Live Pace (₹/d) = Discretionary Money Left ÷ Days Remaining in Cycle',
        details: [
          'Base Daily Allowance: Total Discretionary Budget ÷ Total Days in Month (static baseline).',
          'Live Pace: Updates in real-time as you log transactions, showing your exact safe daily spend limit.'
        ]
      },
      {
        title: 'Speedometer Dial & Buffer Days',
        description: 'Visual indicator of your spending velocity compared to your target daily allowance.',
        badge: 'Burn Velocity',
        formula: 'Buffer Days = Total Money Left ÷ Base Daily Budget',
        details: [
          '🟢 Ahead of Pace: Spending below threshold; surplus builds your buffer.',
          '🟡 On Pace: In harmony with monthly targets.',
          '🔴 Slow Down: Higher daily burn rate; future days adjust lower.',
          'Buffer Days: Estimates how many days your cash will last at baseline speed.'
        ]
      }
    ],
    proTip: 'Want to treat yourself on the weekend? Save a few hundred rupees during weekdays to watch your daily boost (/d boost) rise automatically.'
  },
  {
    id: 'effective',
    category: 'effective',
    title: '2. Effective Money & Deficit Handling',
    subtitle: 'Net purchasing power factoring in friend debts and loan offsets',
    icon: Flame,
    badge: 'Hero Card',
    summary: 'Your wallet cash and your true purchasing power are not always the same when friends owe you money. The Effective Money pill bridges this gap in real-time.',
    keywords: ['effective', 'effective money', 'breakdown', 'deficit', 'budget deficit', 'to receive', 'owed', 'lent', 'repayment', 'negative budget'],
    cards: [
      {
        title: 'What is Effective Money?',
        description: 'Effective Money calculates your true discretionary balance after adding back all money that friends owe you for loans or group split bills.',
        badge: 'Purchasing Power',
        formula: 'Effective Money = Total Money Left + Total to Receive from Friends',
        details: [
          'If you have ₹500 in your wallet and friends owe you ₹1,000, your Effective balance is ₹1,500.',
          'It reflects what you will actually possess once outstanding debts are settled.'
        ]
      },
      {
        title: 'Full Equation Breakdown in Deficit',
        description: 'When your personal spending exceeds your monthly budget (budget deficit), the hero card displays a clear full equation breakdown.',
        badge: 'Deficit Mode',
        formula: '⚡ Effective: ₹9.75 (-₹535.25 + ₹545.00)',
        details: [
          'Highlights the negative deficit clearly (-₹535.25) rather than hiding the minus sign.',
          'Shows how the incoming friend loans (+₹545.00) offset the deficit to produce net positive purchasing power.',
          'When budget is positive, it automatically compacts to (e.g. ⚡ Effective: ₹584 (+₹545)).'
        ]
      },
      {
        title: 'Always Visible on Mobile',
        description: 'The effective breakdown pill is optimized for small screens, using responsive auto-wrapping to guarantee the friend breakdown is never hidden on phones.',
        badge: 'Cross-Platform',
        details: [
          'Works identically on Web and Android native APK.',
          'Responsive font scaling prevents clipping on narrow mobile screens.'
        ]
      }
    ],
    proTip: 'If your card shows "Budget Deficit", don\'t panic! Check the Effective breakdown pill to see if unsettled friend loans will balance you back into surplus.'
  },
  {
    id: 'groups',
    category: 'groups',
    title: '3. Groups & Bill Splitting',
    subtitle: 'Shared expenses, equal & unequal splits, multi-payer settlements',
    icon: Users,
    badge: 'Collaboration',
    summary: 'Manage group dinners, trips, flatmates, and events with automated debt calculation, participant selection, and instant receipt verification.',
    keywords: ['groups', 'split', 'split bill', 'group expense', 'equal split', 'unequal split', 'multi-payer', 'flatmates', 'trip', 'dinner'],
    cards: [
      {
        title: 'Multi-Payer Group Expenses',
        description: 'Record group expenses where any member (or multiple members) paid the bill. PaceWise calculates each member\'s exact share.',
        badge: 'Flexible Splits',
        details: [
          'Equal Splits: Divides the total bill equally across selected members with single-cent precision.',
          'Unequal Splits: Assign custom amounts per participant for itemized orders.',
          'Multi-Payer: Supports one person paying for everyone or members paying partial amounts.'
        ]
      },
      {
        title: 'Smart Debt Simplification',
        description: 'Within any group, PaceWise automatically calculates who owes whom, minimizing the number of transactions needed to settle up completely.',
        badge: 'Auto-Balanced',
        details: [
          'Tracks net balances per participant inside the group.',
          'Seamlessly connects group debts to your overall "People & Debts" hub.',
          'Zero-residue math prevents ghost micro-debts from lingering after settling.'
        ]
      },
      {
        title: 'Receipt Image Proofs',
        description: 'Attach itemized bill photos or digital payment receipts directly to any group transaction for instant verification.',
        badge: 'Receipt Vault',
        details: [
          'Stored locally first for instant offline preview.',
          'Uploaded securely to cloud storage for group members to inspect.'
        ]
      }
    ],
    proTip: 'When splitting a group dinner where you paid, your personal share logs as an expense while friends\' shares log as money owed to you—keeping your personal budget 100% accurate!'
  },
  {
    id: 'insights',
    category: 'insights',
    title: '4. Insights & Spending Analytics',
    subtitle: 'Category distribution, trends over time, and financial health velocity',
    icon: PieChart,
    badge: 'Analytics',
    summary: 'Deep-dive into your financial habits with dynamic category charts, historical period scopes, and daily spending velocity graphs.',
    keywords: ['insights', 'analytics', 'charts', 'trends', 'categories', 'spending breakdown', 'this month', 'last month', 'velocity', 'top expense'],
    cards: [
      {
        title: 'Category & Bill Type Distribution',
        description: 'Interactive visual breakdown of where your money went, categorized by discretionary spending (Food, Shopping, Travel) vs fixed recurring bills (Rent, Utilities).',
        badge: 'Category Breakdown',
        details: [
          'Displays total spent and percentage of discretionary pool per category.',
          'Color-coded progress rings and category chips for quick scanning.',
          'Excludes cash transfers and debt loans from expense totals to keep reports authentic.'
        ]
      },
      {
        title: 'Period Scopes (This Month, Last Month, Custom)',
        description: 'Filter your analytics by custom date ranges or pre-configured monthly billing cycles to review your historical performance.',
        badge: 'Period Scope',
        details: [
          'This Month: Live tracking of your current budget cycle.',
          'Last Month: Clean historical archive of your previous monthly cycle.',
          'Custom Range: Analyze specific trips, vacation weeks, or quarterly expenses.'
        ]
      },
      {
        title: 'Daily Spending Velocity & Top Outings',
        description: 'Track your daily burn trendline to spot spending spikes before they threaten your monthly targets.',
        badge: 'Velocity Curve',
        details: [
          'Identifies your largest single transactions and recurring spending leaks.',
          'Compares your actual spending curve against your target pacing baseline.'
        ]
      }
    ],
    proTip: 'Switch to "Last Month" scope in Insights on the 1st of every month to see where your biggest savings came from and plan your new budget cycle.'
  },
  {
    id: 'people',
    category: 'people',
    title: '5. People & Smart Debt Tracking (IOUs)',
    subtitle: 'Lent, Borrowed, Paid for Me, and zero-residue settlements',
    icon: CreditCard,
    badge: 'Debt Engine',
    summary: 'Never forget who owes you or who you owe. PaceWise separates cash loans from product purchases to preserve your monthly budget accuracy.',
    keywords: ['people', 'debts', 'iou', 'lent', 'borrowed', 'paid for me', 'settle', 'settlement', 'repayment', 'precision', 'scientific notation'],
    cards: [
      {
        title: '↗ Lent (+₹) — Asset',
        description: 'You gave cash or transferred money directly to a friend. They owe you money.',
        badge: 'Cash Asset',
        details: [
          'Moves cash out of your wallet balance, but does NOT consume budget.',
          'Appears in the Effective Money pill as incoming purchasing power.'
        ]
      },
      {
        title: '↘ Borrowed (-₹) — Liability',
        description: 'A friend gave you cash or transferred money to your account. You owe them money.',
        badge: 'Cash Loan',
        details: [
          'Adds cash to your wallet balance, but does not count as budget income.',
          'Must be repaid to restore your net debt balance.'
        ]
      },
      {
        title: '⇄ Paid for Me (-₹) — Deferred Expense',
        description: 'A friend paid for your coffee, meal, or ride directly at the counter. You owe them.',
        badge: 'Smart Expense',
        details: [
          'Does NOT pull cash from your wallet today.',
          'When you tap "Settle", you select a category (Food, Cab) so it registers accurately in your analytics without double-counting.'
        ]
      },
      {
        title: 'Zero-Residue Settlement Math',
        description: 'Settlement inputs and balance ledgers are strictly clamped to 2-decimal rounded precision.',
        badge: 'Precision Snapping',
        details: [
          'Snaps IEEE 754 micro-residues (< 0.005) to exactly zero.',
          'Guarantees settlement inputs never populate with scientific notation (e.g. 1.42e-14).',
          'Eliminates ghost debts of ₹0.00 and cleanly deactivates "Unsettled" buttons.'
        ]
      }
    ],
    proTip: 'Always choose "Paid for Me" when a friend picks up the bill for lunch. That way, your food budget gets charged only when you pay them back.'
  },
  {
    id: 'bills',
    category: 'bills',
    title: '6. Mid-Month Bills & Forward Protection',
    subtitle: 'Recurring fixed expenses and retroactive protection',
    icon: Receipt,
    badge: 'Bills Shield',
    summary: 'Recurring bills (Credit Cards, Rent, Wifi) are essential fixed expenses. PaceWise isolates them so they never penalize your past savings.',
    keywords: ['bills', 'mid-month bills', 'recurring', 'forward protection', 'retroactive', 'rent', 'credit card', 'electricity', 'custom bill type'],
    cards: [
      {
        title: 'Forward Pacing Protection',
        description: 'When you pay a bill mid-month (e.g. Credit Card on the 15th), your past carry-forward savings are 100% protected and never docked retroactively.',
        badge: 'Shielded',
        details: [
          'Past saved daily boosts remain untouched.',
          'The bill amount is factored smoothly across remaining days of the month.',
          'Prevents sudden dramatic drops in today\'s allowance.'
        ]
      },
      {
        title: 'Custom Bill Types & Organization',
        description: 'Create custom bill types beyond utilities, such as Gym Memberships, Tuition, Streaming, or Insurance.',
        badge: 'Custom Types',
        details: [
          'Assign distinct icons and custom colors to each bill category.',
          'Track paid vs pending bills to avoid missing due dates.'
        ]
      }
    ],
    proTip: 'Add all your fixed monthly bills at the beginning of your cycle. PaceWise will deduct them from the total pool so your daily allowance only reflects truly discretionary money.'
  },
  {
    id: 'categories',
    category: 'categories',
    title: '7. Categories & Data Safeguards',
    subtitle: 'Default protection, custom types, and mobile gestures',
    icon: Tag,
    badge: 'Safeguards',
    summary: 'Organize your finances freely without fear of data loss or breaking historical records.',
    keywords: ['categories', 'safeguards', 'hidden', 'delete category', 'custom category', 'gestures', 'long-press', 'right-click', 'reorder'],
    cards: [
      {
        title: 'Default Category Protection',
        description: 'Core system categories (Food, Transport, Bills, Salary) cannot be accidentally destroyed.',
        badge: 'Protected',
        details: [
          'Marked as "Hidden" in preferences to keep menus clean.',
          'Can be unhidden anytime in Settings.',
          'Existing transactions always preserve their historical category labels safely.'
        ]
      },
      {
        title: 'Fast Gestures & Customization',
        description: 'Reorder categories and customize your quick-add menu effortlessly.',
        badge: 'Shortcuts',
        details: [
          '💻 Desktop Right-Click: Opens instant context menu to move left/right or hide/delete.',
          '📱 Mobile Long-Press: Press and hold any category chip for 450ms for haptic edit mode.',
          'Top "Customize" Button: Toggle edit mode directly from modal headers.'
        ]
      }
    ],
    proTip: 'Don\'t use "Entertainment" often? Simply hide it from your add modal to keep your favorite daily categories at the very front of the line.'
  },
  {
    id: 'sync',
    category: 'sync',
    title: '8. Offline-First & Realtime Cloud Sync',
    subtitle: 'Local persistence, background queues, and cloud backups',
    icon: Cloud,
    badge: 'Offline-First',
    summary: 'Never let poor network connectivity stop you from logging an expense. PaceWise works 100% offline and syncs automatically when reconnected.',
    keywords: ['offline', 'sync', 'cloud', 'supabase', 'queue', 'persistence', 'local storage', 'backup', 'realtime'],
    cards: [
      {
        title: 'Instant Local Storage',
        description: 'Every transaction, budget update, and friend settlement saves immediately to your device\'s local storage.',
        badge: 'Zero Latency',
        details: [
          'Zero loading spinners: UI updates in under 5 milliseconds.',
          'Works seamlessly in subways, remote areas, and airplane mode.'
        ]
      },
      {
        title: 'Smart Background Sync Queue',
        description: 'When offline, mutations are enqueued in the persistent sync queue.',
        badge: 'Auto-Retry',
        details: [
          'Automatically flushes to Supabase cloud database the moment connection is restored.',
          'Prevents duplicate transactions or dropped updates.',
          'Realtime multi-device sync across all signed-in phones and laptops.'
        ]
      }
    ],
    proTip: 'Look at the cloud sync icon in the top navigation bar: a solid cloud with a checkmark means all your offline data is safely synced to the cloud.'
  },
  {
    id: 'budget',
    category: 'budget',
    title: '9. Budget Duration, Presets & Rollover',
    subtitle: 'Custom pacing windows, dynamic presets, and smart surplus/deficit rollover',
    icon: Calendar,
    badge: 'Budgeting',
    summary: 'Set any custom start & end date (like 1st–14th), create reusable presets, and let PaceWise automatically roll over remaining balances.',
    keywords: ['budget', 'cycle', 'duration', 'custom', 'presets', '14th', '15th', 'rollover', 'total budget', 'total incoming', 'added money', 'income', 'month end', 'surplus', 'deficit recovery', 'notes', 'scratchpad'],
    cards: [
      {
        title: 'Custom Duration & Dynamic Presets',
        description: 'Tap the "X days left" pill on the Dashboard hero card (or Budget Cycle & Duration in Profile) to pace over any custom window.',
        badge: 'Flexible Window',
        details: [
          'Use Quick Presets (1st–14th, 15th–End, Full Month) or tap Edit to create custom Month-Day or Fixed-Day presets.',
          'Shortening your End Date mid-cycle recalculates your daily pace immediately without triggering a rollover.'
        ]
      },
      {
        title: 'Smart Remainder-of-Month & Deficit Rollover',
        description: 'When your active period ends, PaceWise carries forward your exact ending surplus or negative deficit.',
        badge: 'Auto-Rollover',
        details: [
          'Mid-Month End (e.g. 1st–14th): Automatically rolls into 15th–End of Month, then into the full next month.',
          'Deficit Carry-Forward: Negative balances (e.g. from lending cash) carry over accurately so repayments + new income net cleanly.'
        ]
      },
      {
        title: 'Total Budget & Incoming Money Pool',
        description: 'Your cycle budget represents your total incoming discretionary pool.',
        badge: 'Income Pool',
        formula: 'Total Budget = Starting Budget + Additional Income Added Mid-Cycle',
        details: [
          'Adding salary bonuses or freelance income expands your budget pool dynamically.',
          'Hero card displays "of ₹X,XXX total budget" accurately reflecting all incoming funds.'
        ]
      },
      {
        title: 'Standalone Notes Scratchpad',
        description: 'Jot down checklists, reminders, or trip plans right from the Dashboard Notes card or the /notes workspace.',
        badge: 'Decoupled',
        details: [
          'Completely separate from your budget math, transactions, and friend ledgers.',
          'Supports color tags, pinning, instant search, and offline-first Supabase cloud sync.'
        ]
      }
    ],
    proTip: 'Tap "X days left" on the Dashboard hero card anytime to switch between half-month pacing (1st–14th) and full-month pacing.'
  }
];

const FAQS: FaqItem[] = [
  {
    category: 'pacing',
    question: 'What is the difference between "Base Daily Allowance" and "Sustainable Live Pace"?',
    answer: '• Base Daily Allowance: Your static baseline speed calculated as (Total Discretionary Budget ÷ Days in Month). It shows what you would spend daily if you spent exactly the same amount every single day.\n• Sustainable Live Pace (Pace: ₹X/d): Your real-time adaptive speed calculated as (Discretionary Money Left ÷ Days Remaining). If you spend less on earlier days, your live pace increases; if you spend more, it gracefully recalculates lower to keep you completely safe without running out of money.',
    keywords: ['base daily', 'live pace', 'difference', 'pacing', 'speed']
  },
  {
    category: 'pacing',
    question: 'How is "Today\'s Safe-to-Spend" calculated and what is the "/d boost"?',
    answer: 'Today\'s Safe-to-Spend equals your Base Daily Allowance plus your accumulated Carry Forward savings (/d boost). If you spent less than your daily allowance on earlier days, that unspent money rolls forward to give you a daily spending boost. If you spent extra, the engine gently redistributes the deficit so you naturally recover across future days.',
    keywords: ['boost', '/d boost', 'safe to spend', 'calculation', 'carry forward']
  },
  {
    category: 'effective',
    question: 'What does "Effective Money" mean in the dashboard hero card?',
    answer: 'Effective Money represents your true purchasing power: (Total Money Left + Money Owed to You by Friends). For example, if you have ₹500 in your wallet and friends owe you ₹1,000, your Effective balance is ₹1,500. When your budget is in deficit (-₹535.25), the pill displays the full math equation like "⚡ Effective: ₹9.75 (-₹535.25 + ₹545.00)" so you see exactly how friend debts offset your deficit.',
    keywords: ['effective', 'effective money', 'hero card', 'breakdown', 'deficit', 'equation']
  },
  {
    category: 'groups',
    question: 'How do Groups and Split Bills work in PaceWise?',
    answer: 'Groups allow multiple friends or flatmates to share expenses effortlessly. When you record a group bill, you can split it equally or assign custom unequal amounts per person. PaceWise automatically calculates who owes whom and links directly into your People debt ledgers with zero-residue math and receipt photo proofs.',
    keywords: ['groups', 'split bill', 'flatmates', 'group expenses', 'multi-payer']
  },
  {
    category: 'insights',
    question: 'How do Insights and Period Scopes help me analyze spending?',
    answer: 'The Insights tab breaks down your spending into visual category rings and daily velocity trendlines. You can toggle between "This Month", "Last Month", or "Custom Range" to examine historical cycles, compare your discretionary spending against fixed bills, and pinpoint your top expenses.',
    keywords: ['insights', 'analytics', 'period scope', 'this month', 'last month', 'trends']
  },
  {
    category: 'people',
    question: 'What is the difference between Borrowed and "Paid for Me"?',
    answer: '• Borrowed (↘): A friend gave you cash or transferred money into your account. You owe them money, but no specific budget expense category is consumed.\n• Paid for Me (⇄): A friend paid directly for your coffee, meal, or ride. It does not pull cash from your wallet immediately. When you pay them back and tap "Settle", you select a category (e.g. Food, Entertainment) so it accurately registers in your monthly spending analytics without double-counting.',
    keywords: ['borrowed', 'paid for me', 'difference', 'debts', 'people', 'settle']
  },
  {
    category: 'bills',
    question: 'How do mid-month bills work? Does logging a bill penalize my past days?',
    answer: 'No! PaceWise features Forward Pacing Protection. When you log or pay a recurring bill mid-month (e.g. Credit Card on the 15th), your past carry-forward savings are completely protected and never penalized retroactively. The bill amount is smoothly balanced across the remaining days of the month.',
    keywords: ['bills', 'mid-month', 'forward protection', 'retroactive', 'credit card']
  },
  {
    category: 'categories',
    question: 'What happens when I hide a default category versus deleting a custom category?',
    answer: '• Default Categories (Food, Transport, etc.): Cannot be deleted; instead, they are marked as "Hidden" in your preferences so your add menus remain uncluttered. You can unhide them anytime in Settings.\n• Custom Categories: Can be permanently deleted whenever you want.\n• Past Transactions Safety: In all cases, your existing past transactions always preserve their category names safely.',
    keywords: ['categories', 'hidden', 'delete', 'custom category', 'past transactions']
  },
  {
    category: 'sync',
    question: 'Can I use PaceWise completely offline without internet?',
    answer: 'Yes! PaceWise is built offline-first. All your transactions, budget updates, and debt records save instantly to local storage with zero delay. When your device reconnects to the internet, the background sync queue automatically syncs all changes to the cloud securely.',
    keywords: ['offline', 'sync', 'internet', 'queue', 'cloud', 'backup']
  },
  {
    category: 'budget',
    question: 'How do Custom Budget Duration (e.g. 1st–14th) and Smart Rollover work?',
    answer: 'Tap the "X days left" pill on the Dashboard hero card (or Budget Cycle & Duration in Profile) to pick any custom Start and End Date or customize your own Quick Presets. If your cycle ends mid-month (like the 14th), PaceWise automatically rolls over into the 15th through the end of the month, carrying forward your exact ending surplus or deficit.',
    keywords: ['duration', 'custom', '14th', '15th', 'presets', 'rollover', 'budget', 'leftover', 'deficit']
  },
  {
    category: 'general' as any,
    question: 'Are Notes connected to my budget or friend debts?',
    answer: 'No! The Notes scratchpad (on the Dashboard and /notes) is completely standalone and decoupled from your budget math, transactions, and friend balances. Notes save offline-first and sync across your Web and Android devices via Supabase.',
    keywords: ['notes', 'scratchpad', 'reminders', 'sync', 'budget']
  }
];

export function Guide() {
  const [activeTab, setActiveTab] = useState<'all' | 'pacing' | 'effective' | 'groups' | 'insights' | 'people' | 'bills' | 'categories' | 'sync' | 'budget' | 'faqs'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFaqIndex, setExpandedFaqIndex] = useState<number | null>(null);

  const toggleFaq = (index: number) => {
    setExpandedFaqIndex(expandedFaqIndex === index ? null : index);
  };

  // Global full-text search across guide sections and cards
  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GUIDE_SECTIONS.filter(section => {
      const matchesTab = activeTab === 'all' || section.category === activeTab;
      if (!matchesTab) return false;
      if (!q) return true;

      // Check section fields
      const matchesSection = 
        section.title.toLowerCase().includes(q) ||
        section.subtitle.toLowerCase().includes(q) ||
        section.summary.toLowerCase().includes(q) ||
        section.keywords.some(k => k.toLowerCase().includes(q));

      // Check card fields
      const matchesCards = section.cards.some(card => 
        card.title.toLowerCase().includes(q) ||
        card.description.toLowerCase().includes(q) ||
        (card.formula && card.formula.toLowerCase().includes(q)) ||
        (card.details && card.details.some(d => d.toLowerCase().includes(q)))
      );

      return matchesSection || matchesCards;
    });
  }, [activeTab, searchQuery]);

  // Global full-text search across FAQs
  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FAQS.filter(faq => {
      const matchesTab = activeTab === 'all' || activeTab === 'faqs' || faq.category === activeTab;
      if (!matchesTab) return false;
      if (!q) return true;

      return (
        faq.question.toLowerCase().includes(q) ||
        faq.answer.toLowerCase().includes(q) ||
        faq.keywords.some(k => k.toLowerCase().includes(q))
      );
    });
  }, [activeTab, searchQuery]);

  const hasAnyResults = filteredSections.length > 0 || (activeTab === 'all' || activeTab === 'faqs' ? filteredFaqs.length > 0 : false);

  const handleClearSearch = () => {
    setSearchQuery('');
  };

  const quickSearchPills = [
    { label: '⚡ /d Boost', term: 'boost' },
    { label: '🔥 Effective Money', term: 'effective' },
    { label: '👥 Groups & Splits', term: 'groups' },
    { label: '📊 Insights', term: 'insights' },
    { label: '🤝 Paid for Me', term: 'paid for me' },
    { label: '🛡️ Mid-Month Bills', term: 'forward protection' },
    { label: '☁️ Offline Sync', term: 'offline' },
  ];

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300 w-full pb-24 sm:pb-12">
      {/* Hero Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--color-surface)] p-5 sm:p-7 rounded-3xl border border-[var(--color-gray-light)] shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--color-primary)] text-white flex items-center justify-center font-bold shadow-md shrink-0">
            <BookOpen size={24} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-dark)] tracking-tight">
                How PaceWise Works
              </h1>
              <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-[var(--color-surface-light)] text-[var(--color-dark)] border border-[var(--color-gray-light)]">
                Complete System Guide
              </span>
            </div>
            <p className="text-[var(--color-gray-dark)] text-sm sm:text-base mt-1 max-w-3xl leading-relaxed">
              Master daily /d pacing, effective friend money, multi-payer groups, category safeguards, and real-time insights.
            </p>
          </div>
        </div>

        <Link to="/profile">
          <Button variant="outline" size="sm" className="w-full sm:w-auto font-bold gap-1 text-xs cursor-pointer shrink-0">
            Back to Profile
          </Button>
        </Link>
      </header>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex items-center gap-1.5 p-1 bg-[var(--color-surface-light)] rounded-2xl border border-[var(--color-gray-light)] overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'All Topics' },
            { id: 'pacing', label: '⚡ Pacing & /d Boost' },
            { id: 'effective', label: '🔥 Effective Money' },
            { id: 'groups', label: '👥 Groups & Splits' },
            { id: 'insights', label: '📊 Insights' },
            { id: 'people', label: '🤝 People & Debts' },
            { id: 'bills', label: '🛡️ Bills Shield' },
            { id: 'categories', label: '🏷️ Safeguards' },
            { id: 'sync', label: '☁️ Offline & Sync' },
            { id: 'budget', label: '🎯 Budget Cycles' },
            { id: 'faqs', label: '❓ FAQs' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "px-3.5 py-2 text-xs font-bold rounded-xl whitespace-nowrap transition-all cursor-pointer",
                activeTab === tab.id
                  ? "bg-[var(--color-surface)] text-[var(--color-dark)] shadow-sm border border-[var(--color-gray-light)]"
                  : "text-[var(--color-gray-dark)] hover:text-[var(--color-dark)]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Global Live Search Bar */}
        <div className="relative min-w-[280px]">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-gray-dark)]" />
          <input
            type="text"
            placeholder="Search boost, effective, groups, insights..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-8 py-2.5 text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-gray-light)] rounded-xl text-[var(--color-dark)] placeholder-[var(--color-gray-dark)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] shadow-xs"
          />
          {searchQuery && (
            <button
              onClick={handleClearSearch}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-gray-dark)] hover:text-[var(--color-dark)] p-0.5 rounded-full hover:bg-[var(--color-surface-light)] cursor-pointer"
              title="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Quick Search Shortcut Chips */}
      {!searchQuery && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] font-bold text-[var(--color-gray-dark)] uppercase tracking-wider mr-1">
            Quick Topics:
          </span>
          {quickSearchPills.map(pill => (
            <button
              key={pill.term}
              onClick={() => setSearchQuery(pill.term)}
              className="px-2.5 py-1 rounded-lg bg-[var(--color-surface-light)] hover:bg-[var(--color-surface)] border border-[var(--color-gray-light)] text-[11px] font-semibold text-[var(--color-dark)] transition-colors cursor-pointer"
            >
              {pill.label}
            </button>
          ))}
        </div>
      )}

      {/* Main Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full">
        
        {/* Left Column: Full-Text Filtered System Explanations */}
        <div className="lg:col-span-8 space-y-6">

          {/* Search Result Feedback Banner */}
          {searchQuery && (
            <div className="p-3.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-gray-light)] flex items-center justify-between text-xs text-[var(--color-dark)] shadow-sm">
              <span className="flex items-center gap-2">
                <Search size={16} className="text-[var(--color-primary)]" />
                Showing search results for <strong className="text-[var(--color-primary)] font-bold">"{searchQuery}"</strong> ({filteredSections.length} sections, {filteredFaqs.length} FAQs)
              </span>
              <button 
                onClick={handleClearSearch}
                className="text-[var(--color-primary)] font-bold hover:underline cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          )}

          {/* Dynamic Guide Sections */}
          {filteredSections.map((section) => {
            const IconComponent = section.icon;
            return (
              <section key={section.id} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[var(--color-primary)]/10 text-[var(--color-primary)] flex items-center justify-center font-bold shrink-0">
                      <IconComponent size={18} />
                    </div>
                    <div>
                      <h2 className="text-lg sm:text-xl font-extrabold text-[var(--color-dark)]">
                        {section.title}
                      </h2>
                      <p className="text-xs text-[var(--color-gray-dark)]">
                        {section.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-[var(--color-surface-light)] text-[var(--color-dark)] border border-[var(--color-gray-light)] hidden sm:inline-block">
                    {section.badge}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-[var(--color-dark)] leading-relaxed font-medium bg-[var(--color-surface-light)]/40 p-3 rounded-xl border border-[var(--color-gray-light)]/60">
                  {section.summary}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {section.cards.map((card) => (
                    <Card key={card.title} className="p-5 border-[var(--color-gray-light)] flex flex-col justify-between bg-[var(--color-surface)] shadow-sm space-y-3">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-sm sm:text-base font-bold text-[var(--color-dark)]">
                            {card.title}
                          </h3>
                          {card.badge && (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[var(--color-surface-light)] text-[var(--color-dark)] border border-[var(--color-gray-light)]">
                              {card.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--color-gray-dark)] leading-relaxed">
                          {card.description}
                        </p>
                      </div>

                      {card.formula && (
                        <div className="p-2.5 bg-[var(--color-surface-light)] rounded-xl border border-[var(--color-gray-light)] text-[11px] font-mono font-bold text-[var(--color-primary)]">
                          📐 {card.formula}
                        </div>
                      )}

                      {card.details && card.details.length > 0 && (
                        <ul className="space-y-1.5 pt-1 border-t border-[var(--color-gray-light)]/60 text-[11px] text-[var(--color-dark)]">
                          {card.details.map((detail, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <span className="text-[var(--color-primary)] font-black shrink-0">•</span>
                              <span>{detail}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </Card>
                  ))}
                </div>

                {section.proTip && (
                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <Sparkles size={16} className="text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-bold">Pro-Tip:</strong> {section.proTip}
                    </div>
                  </div>
                )}
              </section>
            );
          })}

          {/* ── Filtered FAQs Section ── */}
          {(activeTab === 'all' || activeTab === 'faqs' || filteredSections.length === 0) && filteredFaqs.length > 0 && (
            <section className="space-y-4 pt-2">
              <div className="flex items-center gap-2">
                <HelpCircle className="text-amber-500" size={20} />
                <h2 className="text-xl font-extrabold text-[var(--color-dark)]">
                  Frequently Asked Questions ({filteredFaqs.length})
                </h2>
              </div>

              <div className="space-y-3">
                {filteredFaqs.map((faq, index) => {
                  const isExpanded = expandedFaqIndex === index;
                  return (
                    <Card 
                      key={faq.question}
                      className="border-[var(--color-gray-light)] overflow-hidden transition-all bg-[var(--color-surface)] shadow-sm"
                    >
                      <button
                        onClick={() => toggleFaq(index)}
                        className="w-full p-4 sm:p-5 flex items-center justify-between text-left gap-4 hover:bg-[var(--color-surface-light)] transition-colors cursor-pointer"
                      >
                        <span className="font-bold text-sm sm:text-base text-[var(--color-dark)]">
                          {faq.question}
                        </span>
                        {isExpanded ? (
                          <ChevronUp size={18} className="text-[var(--color-gray-dark)] shrink-0" />
                        ) : (
                          <ChevronDown size={18} className="text-[var(--color-gray-dark)] shrink-0" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="px-4 sm:px-5 pb-5 pt-2 text-xs sm:text-sm text-[var(--color-dark)] leading-relaxed border-t border-[var(--color-gray-light)] bg-[var(--color-surface-light)]/60 whitespace-pre-line animate-in fade-in duration-150 font-medium">
                          {faq.answer}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </section>
          )}

          {/* Empty Search State */}
          {!hasAnyResults && (
            <div className="text-center py-16 px-4 bg-[var(--color-surface)] rounded-3xl border border-[var(--color-gray-light)] text-[var(--color-gray-dark)] space-y-3 shadow-sm">
              <Search size={36} className="mx-auto text-[var(--color-primary)] opacity-40" />
              <h3 className="font-extrabold text-base text-[var(--color-dark)]">
                No matching features or guide topics found
              </h3>
              <p className="text-xs max-w-md mx-auto leading-relaxed">
                We couldn't find anything matching "{searchQuery}". Try searching for keywords like <strong className="text-[var(--color-dark)]">boost</strong>, <strong className="text-[var(--color-dark)]">effective</strong>, <strong className="text-[var(--color-dark)]">groups</strong>, <strong className="text-[var(--color-dark)]">insights</strong>, or <strong className="text-[var(--color-dark)]">paid for me</strong>.
              </p>
              <div className="pt-2">
                <Button 
                  onClick={handleClearSearch}
                  variant="outline"
                  size="sm"
                  className="font-bold text-xs"
                >
                  Clear Search & View All Guides
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Quick Reference & Formulas Sidebar */}
        <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-6">
          
          {/* Mathematical Formulas Card */}
          <Card className="p-5 border-[var(--color-gray-light)] bg-[var(--color-surface)] shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[var(--color-primary)]/10 text-[var(--color-primary)] flex items-center justify-center font-bold">
                <Calculator size={16} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--color-dark)]">Formulas Cheat Sheet</h3>
                <p className="text-[10px] text-[var(--color-gray-dark)]">Core mathematical rules</p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)]">
                <p className="font-bold text-[var(--color-dark)] text-[11px] mb-1">⚡ Daily Pacing Boost (/d Boost)</p>
                <code className="text-[11px] font-bold text-[var(--color-primary)] font-mono block">
                  Daily Allowance + Carry Forward
                </code>
              </div>

              <div className="p-3 rounded-xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)]">
                <p className="font-bold text-[var(--color-dark)] text-[11px] mb-1">🔥 Effective Purchasing Power</p>
                <code className="text-[11px] font-bold text-amber-600 dark:text-amber-400 font-mono block">
                  Money Left + Friend Debt (toReceive)
                </code>
              </div>

              <div className="p-3 rounded-xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)]">
                <p className="font-bold text-[var(--color-dark)] text-[11px] mb-1">🧭 Sustainable Live Pace</p>
                <code className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 font-mono block">
                  Money Left ÷ Days Remaining
                </code>
              </div>

              <div className="p-3 rounded-xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)]">
                <p className="font-bold text-[var(--color-dark)] text-[11px] mb-1">⏳ Buffer Days Indicator</p>
                <code className="text-[11px] font-bold text-purple-700 dark:text-purple-400 font-mono block">
                  Money Left ÷ Base Daily Budget
                </code>
              </div>
            </div>
          </Card>

          {/* Speed Dial Matrix */}
          <Card className="p-5 border-[var(--color-gray-light)] bg-[var(--color-surface)] shadow-sm space-y-3.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center font-bold">
                <Gauge size={16} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--color-dark)]">Speedometer Status</h3>
                <p className="text-[10px] text-[var(--color-gray-dark)]">Burn rate velocity</p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] flex items-start gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 shrink-0" />
                <div>
                  <p className="font-bold text-[var(--color-dark)]">Ahead of Pace</p>
                  <p className="text-[11px] text-[var(--color-gray-dark)] mt-0.5">Under-spending builds surplus that rolls into your daily boost.</p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] flex items-start gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 mt-1 shrink-0" />
                <div>
                  <p className="font-bold text-[var(--color-dark)]">On Pace</p>
                  <p className="text-[11px] text-[var(--color-gray-dark)] mt-0.5">Daily rate is in balance with your monthly budget targets.</p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] flex items-start gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 mt-1 shrink-0" />
                <div>
                  <p className="font-bold text-[var(--color-dark)]">Slow Down</p>
                  <p className="text-[11px] text-[var(--color-gray-dark)] mt-0.5">Higher burn. Future days adjust smoothly downward to self-heal.</p>
                </div>
              </div>
            </div>
          </Card>

          {/* Quick Hub Navigation Links */}
          <Card className="p-5 border-[var(--color-gray-light)] bg-[var(--color-surface)] shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                <Compass size={16} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--color-dark)]">Feature Quick Links</h3>
                <p className="text-[10px] text-[var(--color-gray-dark)]">Jump to features</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
              <Link to="/" className="p-2.5 rounded-xl bg-[var(--color-surface-light)] hover:bg-[var(--color-gray-light)]/40 border border-[var(--color-gray-light)] text-center transition-colors text-[var(--color-dark)]">
                ⚡ Dashboard
              </Link>
              <Link to="/groups" className="p-2.5 rounded-xl bg-[var(--color-surface-light)] hover:bg-[var(--color-gray-light)]/40 border border-[var(--color-gray-light)] text-center transition-colors text-[var(--color-dark)]">
                👥 Groups
              </Link>
              <Link to="/insights" className="p-2.5 rounded-xl bg-[var(--color-surface-light)] hover:bg-[var(--color-gray-light)]/40 border border-[var(--color-gray-light)] text-center transition-colors text-[var(--color-dark)]">
                📊 Insights
              </Link>
              <Link to="/people" className="p-2.5 rounded-xl bg-[var(--color-surface-light)] hover:bg-[var(--color-gray-light)]/40 border border-[var(--color-gray-light)] text-center transition-colors text-[var(--color-dark)]">
                🤝 People
              </Link>
            </div>
          </Card>

        </div>
      </div>
    </div>
  );
}
