# PaceWise

An offline-first personal expense, daily pacing, shared bill, and budget tracker for **Web** and **Android**.

> **Spend smarter. Stay on pace.**

---

## ✨ Features

- ⚡ **Dynamic Daily Pacing (`/d Boost`)** – Automatically calculates Today's Safe-to-Spend allowance, Carry Forward surplus, Sustainable Live Pace, and Buffer Days.
- 📅 **Custom Budget Duration & Dynamic Presets** – Customize any start/end date (e.g., `1st – 14th`) from the Dashboard `days left` pill or Profile, or build custom **Month Days** / **Fixed Days** presets.
- 🔄 **Smart Auto-Rollover (Surplus & Deficit)** – Mid-month cycles (e.g., `1st – 14th`) automatically roll into `15th – End of Month`, carrying forward exact ending surpluses or negative deficits without double-counting.
- 🔥 **Effective Purchasing Power** – Displays net effective balance (`Money Left + Friend Debts`), with full equation breakdown when in budget deficit.
- 📝 **Standalone Notes (`/notes`)** – Offline-first personal scratchpad on the Dashboard and `/notes` with color tags, pinning, search, and Supabase cloud sync (completely decoupled from budget math).
- ⚡ **Floating Quick Actions Speed-Dial** – Collapsible bottom-right action menu for instant **Expense**, **Income**, **Pay Bill**, and **Person** logging.
- 👥 **People, IOUs & Groups** – Track **Lent**, **Borrowed**, and **Paid for Me** debts with 2-decimal zero-residue settlements, multi-payer **Groups**, and receipt image attachments.
- 📈 **Spending Insights** – Category distribution rings, custom cycle weekly progression, and historical period scopes (`This Month`, `Last Month`, `Custom`).
- 🔐 **Email/Password & Google OAuth** – Secure Supabase Auth with Web redirect and native Android deep-linking (`com.pacewise.app://auth-callback`).
- ☁️ **Offline-First & Auto-Retry Sync** – Instant `localStorage` persistence with background `pendingSyncQueue` auto-retry every 10s and transparent sync status.
- 📱 **Web & Android Native (Capacitor 8)** – Responsive mobile/desktop UI, hardware back-button support, biometric/camera integration, and in-app APK updater.

---

## 🛠️ Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide React
- **State & Persistence:** Zustand (offline-first `localStorage` + `pendingSyncQueue`)
- **Backend:** Supabase (PostgreSQL, Auth, Row Level Security)
- **Mobile Native:** Capacitor 8 (Android APK, FileProvider, `AppUpdaterPlugin`)
- **Testing:** Vitest (unit & integration test suites)

---

## 🏗️ Architecture

PaceWise is an offline-first Single Page Application (SPA) packaged for Web (Vercel) and Android (Capacitor).

**Data Flow:**
1. **Authentication:** Supabase handles Email/Password and Google OAuth (`com.pacewise.app://auth-callback` on Android).
2. **Offline-First Local Store:** All mutations update Zustand + `localStorage` immediately with zero network latency.
3. **Background Cloud Sync:** Online mutations write directly to Supabase; offline or transient failures enqueue into `pendingSyncQueue` and auto-retry every 10 seconds when online.
4. **PostgreSQL / RLS:** Row Level Security ensures every user can only read and write their own rows.

---

## ☁️ Supabase Database Tables

All tables are isolated by `user_id` via Row Level Security (RLS):
- `profiles` – User display names and account metadata.
- `budget_configs` – Active budget cycle (`start_date`, `end_date`), `total_money`, currency, and theme.
- `transactions` – Expenses, income, bills, rollovers, and person debt entries.
- `people` – Friends and rolling net debt balances.
- `notes` – Standalone personal notes (`supabase/add_notes_table.sql`).

---

## 🚀 Getting Started

### 1. Clone & Install
```bash
git clone https://github.com/abhinavbharti2345/PaceWise.git
cd PaceWise
npm install
```

### 2. Configure Environment Variables
Create a `.env` file in the root directory:
```env
VITE_SUPABASE_URL="your_supabase_project_url"
VITE_SUPABASE_PUBLISHABLE_KEY="your_supabase_publishable_key"
```
*(Never commit `.env` or expose Service Role keys.)*

### 3. Database Setup
1. Open the **SQL Editor** in your Supabase dashboard.
2. Run `Docs/supabase-schema.sql` for core tables and RLS policies.
3. Run `supabase/add_notes_table.sql` to enable cloud-synced Notes.

### 4. Development & Build
```bash
npm run dev       # Start local dev server
npm run build     # Type-check (tsc -b) and build production bundle
npx vitest run    # Run unit & integration test suites
```

### 5. Android APK Build
```bash
npx cap sync android
cmd /c "cd android && gradlew.bat assembleRelease"
```

---

## 🧪 Testing

```bash
npx vitest run
```
*(85/85 tests passing across 5 test files covering budget engine, group splits, insights period scope, store isolation, rollover math, notes, and custom duration presets.)*

---

## 📁 Project Structure

```text
src/
├── components/      # Reusable UI components, modals (BudgetDurationModal, NoteModal, etc.)
├── features/        # Core calculation engines (budgetEngine.ts, groupEngine.ts)
├── hooks/           # Custom hooks (useMonthRollover, useAppUpdate, useNetworkStatus)
├── lib/             # Supabase client, offline sync engine, modalStack, receiptStorage
├── pages/           # Route views (Dashboard, Transactions, People, Groups, Insights, Notes, Profile, Guide)
├── store/           # Zustand stores (useStore, useAuthStore, useGroupStore)
├── utils/           # Currency, date, and category helpers
└── App.tsx          # Router, auth guard, and native deep-link handler
```
