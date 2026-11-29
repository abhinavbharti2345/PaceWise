# PaceWise Multi-Agent Architecture & Coordination Guide

Welcome to the multi-agent coordination architecture for **PaceWise**. To prevent file collisions, merge conflicts, and regressions in this full-stack hybrid web/Android codebase, all AI agents must follow this document strictly.

---

## 1. Project Overview & Tech Stack
- **Application:** PaceWise (Personal Expense & Budget Tracker, Split Bill, Friend Debts, Receipt Vault)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **State & Sync:** Zustand with offline persistence, Supabase (Auth, PostgreSQL, Realtime)
- **Mobile Native:** Capacitor 8 for Android, Native Java Plugins (`AppUpdaterPlugin.java`), FileProvider
- **Testing:** Vitest (unit & integration tests, store isolation, budget engine verification)

---

## 2. Team Topology & Exclusive File Ownership

| Agent | Role | Core Responsibility | Exclusive File Ownership | Strict Boundaries |
|---|---|---|---|---|
| **Agent-1** | **Lead Orchestrator** | Architecture, task breakdown, release management, graphify updates | `package.json`, `android/app/build.gradle` (versioning only), `src/hooks/useAppUpdate.ts` (`CURRENT_VERSION`), `ideas/`, `.agents/rules/`, `graphify-out/` | **Never** edit React UI views or Android Java code directly. |
| **Agent-2** | **Backend & Sync** | Supabase database, offline queue engine, store persistence, calculations | `supabase/`, `src/lib/` (except `appUpdater.ts`), `src/store/`, `src/features/` | **Never** modify React `.tsx` components or Android Java source. |
| **Agent-3** | **Frontend UI** | React views, layout, Tailwind styles, modals, responsive design | `src/components/`, `src/pages/`, `src/index.css`, `src/App.tsx`, `src/main.tsx`, `src/hooks/` (except version string) | **Never** alter Supabase SQL migrations, Android Java plugins, or release version numbers. |
| **Agent-4** | **Android Native** | Capacitor plugins, Android Manifest, Java native code, APK build configs | `android/` (except versioning in `build.gradle`), `src/lib/appUpdater.ts`, `capacitor.config.ts` | **Never** edit React page components or Supabase database schemas. |
| **Agent-5** | **QA & Verification** | Vitest test suites, test mocks, performance/security audit checks | `tests/`, `audit/`, `vitest.config.ts` | **Read-only** on production product code; never commit feature code directly. |

---

## 3. Mandatory `agent_talk/` Blackboard Protocol

All agents coordinate asynchronously through the markdown blackboard in `agent_talk/`.

### Rule 1: Read-Before-Work
Before beginning any implementation or task:
1. Open and read partner logs in `agent_talk/` (especially `AGENT_1_LEAD.md` and your direct upstream dependencies).
2. Check for recent contract changes, schema additions, or `BLOCKED` states.

### Rule 2: Append-After-Change
Immediately upon modifying or verifying code:
1. Append a timestamped entry to **YOUR OWN log file** (`agent_talk/AGENT_<N>_<ROLE>.md`).
2. Include the standard entry fields:
   - `### [YYYY-MM-DD HH:MM] — <Brief Summary>`
   - `Agent`: Your name and role
   - `Status`: `READY` | `IN_PROGRESS` | `BLOCKED` | `VERIFIED`
   - `Files Modified / Created`: List of exact file paths
   - `Interface Contracts / Breaking Changes`: New function signatures, schemas, or props
   - `Verification`: Command run + result (e.g., `npx vitest run -> 76 passed`)
   - `Message to @Agent-<Target>`: Actionable handoff note

### Rule 3: Append-Only & Single Writer
- Agents may **ONLY write to their designated log file**.
- Never overwrite past history; always append to the bottom.

---

## 4. Single Knowledge Graph Owner (`graphify`)
- **Exclusive Authority:** Only **Agent-1 (Lead Orchestrator)** is permitted to run `graphify update .`.
- **Read-Only Access:** Agents 2 through 5 may only run read-only queries:
  - `graphify query "<question>"`
  - `graphify explain "<concept>"`
  - `graphify path "<A>" "<B>"`

---

## 5. Non-Negotiable Project Constraints

1. **Zero Overwrite Release Policy**:
   - Follow [.agents/rules/release-management.md](.agents/rules/release-management.md).
   - Past releases (`v1.2.0`, `v1.2.1`) and their APK files are immutable. Always bump versions (`1.2.x`), increment `versionCode` by 1 in `android/app/build.gradle`, and cut a new GitHub release tag.

2. **Offline-First & Local Storage Integrity**:
   - All financial data, transactions, and friend records MUST persist locally in Zustand / localStorage first.
   - Network mutations must be enqueued in the offline sync queue (`sync_queue`) and synced in the background.

3. **Platform Isolation**:
   - Android-specific features (APK in-app updater, camera storage, biometric auth) must be gated by `Capacitor.isNativePlatform()`.
   - The web app must never display APK download popups or check GitHub release endpoints.

4. **Zero Build & Test Regressions**:
   - Every agent handoff must verify that:
     ```bash
     npm run build     # TypeScript & Vite must pass with 0 errors
     npx vitest run    # All test suites must pass 100%
     ```

---

## 6. Agent Trigger Matrix & Handoff Flow (When to Prompt Which Agent)

Follow this clear dispatch guide to know exactly which agent to trigger at each stage of a task:

### The Standard Development Lifecycle

```text
               [User Task / Feature Request]
                             │
            ┌────────────────┴────────────────┐
            ▼                                 ▼
   [Data / Engine Change]            [Pure UI / Styling Fix]
            │                                 │
     (1) Prompt Agent-2               (1) Prompt Agent-3
   (Backend, Store, Engine)             (Views, Modals, CSS)
            │                                 │
            ▼                                 ▼
     (2) Prompt Agent-3                (2) Prompt Agent-5
   (Connect UI to new engine)             (Run Test Suites)
            │                                 │
            └────────────────┬────────────────┘
                             │ (If Android native changes involved)
                             ├──────────────────────────┐
                             ▼                          ▼
                      (3) Prompt Agent-5         (3) Prompt Agent-4
                      (QA & Vitest Tests)       (Capacitor / Android Java)
                             │                          │
                             └────────────┬─────────────┘
                                          ▼
                                   (4) Prompt Agent-1
                             (Bump SemVer, Compile Release APK)
```

### Quick Trigger Matrix

| Task / Scenario | Who to Prompt First | Who to Prompt Next | Hand-off Condition |
|---|---|---|---|
| **Calculation / Math / Store Change** (e.g. Budget Total, Split formulas) | **Agent-2** (Backend & Sync) | **Agent-3** $\rightarrow$ **Agent-5** | Agent-2 posts `Status: VERIFIED` in `AGENT_2_BACKEND_SYNC.md` with new exported fields |
| **New Database Table / Supabase Migration** | **Agent-2** (Backend & Sync) | **Agent-3** $\rightarrow$ **Agent-5** | Agent-2 applies migration and adds offline sync queue handler |
| **UI Polish / Redesign / CSS / Modal Fix** (e.g. Button layout, colors) | **Agent-3** (Frontend UI) | **Agent-5** (QA) | Agent-3 confirms `npm run build` passes with 0 errors |
| **Android Permissions / Java Plugins / Native Updater** | **Agent-4** (Android Native) | **Agent-5** $\rightarrow$ **Agent-1** | Agent-4 confirms `gradlew assembleRelease` compiles cleanly |
| **Test Suite Maintenance / Regression Verification** | **Agent-5** (QA) | **Agent-1** (Lead) | All 76+ tests pass green (`npx vitest run`) |
| **New Release Tag / APK Build / Version Bump (`1.2.x`)** | **Agent-1** (Lead Orchestrator) | User (publish release) | All upstream tests pass; Agent-1 cuts new release files |

### When to Transition Between Agents
1. **Never prompt two agents to edit simultaneously**: Run them sequentially in pipeline order.
2. **Check the Blackboard Before Calling the Next Agent**:
   - Open `agent_talk/AGENT_<Current>.md`.
   - Verify `Status: VERIFIED` and check `Message to @Agent-<Next>`.
   - Once verified, feed the corresponding starter prompt to the next agent.

