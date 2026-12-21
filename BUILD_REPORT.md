# Complete Build & Architecture Report — Northstar Upgraded

**Application:** Northstar — Post-Diagnosis Care-Navigation Companion  
**Platform Stack:** React 19 · TanStack Start / Router · Vite 8 · Tailwind CSS v4 · Nitro Node Server · Firebase Auth & Firestore · Google Gemini API (`@google/genai`)  
**Repository Target:** `NorthStar_upgraded`

---

## 1. Upgrade Overview (Original Prototype → Full-Stack Platform)

Northstar was originally imported as a static prototype backed by external no-code webhooks (`Make.com`) and `Supabase` SQL tables. It has been rebuilt and upgraded from the ground up into a unified, self-contained **TypeScript full-stack web application** hosted cleanly on Node + Firebase:

| Dimension                | Original Prototype                 | Northstar Upgraded (Current Build)                                                                                                                                                  |
| ------------------------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Orchestration & AI**   | External Make.com webhook          | Native server endpoints (`/api/chat`, `/api/tts`) using `@google/genai` Interactions API (`gemini-helium`, `gemini-3.8-flash-lite-tts`) with `store: false` and SSE token streaming |
| **Database & Auth**      | Supabase REST + shared-secret auth | Firebase Authentication (verified Google accounts) + Cloud Firestore across 14 structured collections protected by strict RBAC rules                                                |
| **Chat Personalization** | Manual scenario/focus picker       | General auto-adaptive companion that infers topics dynamically from query, conversation history, home check-ins, care memories, clinic guidance, and hospital records               |
| **Hospital Integration** | None                               | Independent **Hospital Portal** allowing approved clinicians to upload patient care summaries & publish non-PHI clinic guidance policies                                            |
| **Governance & QA**      | Manual external testing            | Built-in **Admin Console** with live UI-based 6-test QA suite, custom regression cases, hospital approvals, user role management, and safety event auditing                         |
| **Accessibility**        | Standard text chat                 | Plain-language toggle, Web Speech API dictation, Gemini TTS WAV read-aloud, high-contrast calm editorial UI, printable/copyable visit agendas                                       |
| **Security Posture**     | Soft client shared secret          | Default-deny Firestore RBAC rules (deployed & verified), per-IP rate limiting, pre-parse byte caps, prompt delimiter isolation, security headers, 0 dependency vulnerabilities      |

---

## 2. Complete Inventory of Built Features

### 2.1 Server-Side Endpoints & Security Middleware

- **`src/server.ts` & Production Serving (`package.json`, `vite.config.ts`)** — Custom Nitro/TanStack Start server entry (`preset: "node-server"`) started via `"start": "node .output/server/index.mjs"`, intercepting `POST /api/chat` and `POST /api/tts`, normalizing SSR errors, suppressing benign third-party `"use client"` `MODULE_LEVEL_DIRECTIVE` Rolldown warnings in `vite.config.ts`, and attaching `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` via `withSecurityHeaders`.
- **`src/server/chat.ts`** — Full chat pipeline:
  1. Per-IP sliding-window rate limiter (`45` req/min).
  2. Strict pre-parse JSON payload cap (`32 KB`) + Zod request validation (`RequestSchema`).
  3. Automatic weighted topic scoring (`inferTopicScores`) across user message, history, hospital records, and check-ins.
  4. **Deterministic 911/988 Emergency Gate** (`evaluateSafetyGate`) returning immediate escalation without calling Gemini.
  5. **Deterministic Clinical Dosing/Diagnosis Refusal Gate** (`evaluateScopePrecheck`) returning safe care-team redirection without calling Gemini.
  6. Retrieval-grounded ranking (`retrieveDocumentsWithTrace`) over `KNOWLEDGE_DOCS` with token match traces.
  7. Prompt injection hardening (`wrapUntrustedBlock`) isolating untrusted patient, check-in, memory, policy, and hospital blocks inside sanitized XML-style data tags.
  8. Gemini Interactions API (`gemini-helium`, `thinking_level: "low"`, strict JSON schema output, `store: false`) supporting both SSE streaming (`stream: true`) and unary retry mode (`stream: false`).
  9. Server-side citation allowlist verification (`allowedIds`) ensuring only retrieved document IDs are surfaced as citations.
- **`src/server/tts.ts`** — Text-to-speech endpoint (`25` req/min rate limit, `8 KB` cap, `1–1,600` chars) synthesizing natural calm healthcare navigator speech via `gemini-3.8-flash-lite-tts` (`Kore` voice, `en-US`, `audio/wav`, `store: false`).
- **`src/server/security.ts`** — Bounded in-memory sliding-window rate limiter (`2,000` bucket cap), chunked stream byte-limit reader (`readJsonWithLimit`), control-char & tag delimiter sanitizer (`sanitizePromptData`), and response security header helper.

### 2.2 Core Engine & Curated Knowledge Base

- **`src/lib/northstar-engine.ts`** — Pure, framework-independent logic module shared by server and client:
  - `evaluateSafetyGate` (crisis 988 & medical emergency 911 rules)
  - `evaluateScopePrecheck` (medication/dosing/diagnosis guardrails)
  - `inferTopicScores` & `inferTopicsFromContext`
  - `retrieveDocumentsWithTrace` (synonym-expanded lexical & topic-weighted scoring)
  - `extractRelevantGlossary`
  - `buildRecoveryChecklist` (synthesizes _Today_, _This week_, and _Before next visit_ tasks from hospital records)
  - `extractPartialReplyFromJsonBuffer` (incremental streaming reply parser)
- **`src/data/knowledge-base.ts`** — 22 curated educational/navigation documents (`KNOWLEDGE_DOCS`), 11 plain-language glossary terms (`GLOSSARY_TERMS`), and 6 topic domains (`t2d`, `breast`, `ra`, `htn`, `ckd`, `navigation`).

- **`src/lib/account-privacy.ts` & `src/lib/firestore-service.ts`** — Pure privacy guardrails (`isConfirmationPhraseValid`, `canDeleteAccountSelfService`, `buildPrivacySummary`, `chunkArray`) and chunked batch deletion (`<= 400` ops/batch): `clearUserPersonalData(uid)` deletes subcollection `sessions/{id}/messages` before parent `sessions`, plus `visitQuestions`, `homeCheckIns`, `careMemories`, and `safetyEvents`; `deleteUserAccountData(uid)` additionally removes `hospitalRequests/{uid}` and `users/{uid}` while preserving clinic-managed `/hospitalRecords`.

### 2.3 Frontend Workspace & Views (`src/routes/` & `src/components/northstar/`)

- **`src/routes/index.tsx`** — Main `NorthstarWorkspace` coordinating Auth state, Guest vs. Firestore real-time subscriptions, streaming chat UX, voice dictation, TTS playback, auto-synced hospital context banner, shared-browser sign-out cleanup, self-service privacy actions (`privacyNotice`), and tab switching.
- **`src/components/northstar/TopBar.tsx`** — 3-zone header (`Northstar` brand mark, 5 workspace tabs: `Companion`, `Visit prep`, `Library`, `Hospital`, `Admin`, and Google Sign-In/Out controls with clickable active role badge opening **Account and data privacy**).
- **`src/components/northstar/AccountPrivacyModal.tsx`** — Accessible `role="dialog"` privacy controls displaying stored counts (`tabular-nums`), clinic-managed `hospitalRecords` preservation notice, `CLEAR` personal history workflow, and `DELETE` permanent account workflow with Primary Admin protection and Secondary Admin / Hospital Staff warnings.
- **`src/components/northstar/SafetyPanel.tsx`** — Sticky right-hand rail featuring 3 tabs:
  - `Trace`: Emergency gate status, scope decision, topic scores, retrieval match scores, active context sources, and latency.
  - `Memory`: Persistent patient care notes (`/careMemories`).
  - `Chats`: Saved conversation history (`/sessions`) with load & cascade delete.
- **`src/components/northstar/VisitPrepView.tsx`** — 3-part Visit Prep workspace:
  - Care-team question checklist with topic tags, completion toggles, filter, clipboard copy, and print support.
  - Auto-generated Recovery Timeline from hospital records.
  - Between-visit Home Check-Ins log (`Blood Pressure`, `Blood Sugar`, `Symptom / Pain`, `Medication Note`).
- **`src/components/northstar/KnowledgeLibraryView.tsx`** — Searchable, topic-filterable reference library of 22 guides and 11 glossary terms with one-click _"Ask Northstar"_ launch actions.
- **`src/components/northstar/HospitalPortalView.tsx`** — Dedicated hospital staff portal:
  - Onboarding request form for unlinked clinicians.
  - Facility switcher (for Admins) and patient care record CRUD (`Active Care`, `Pre-Op`, `Discharged`, `Follow-Up Due`) with search, status filters, and synthetic demo data seeding.
  - Clinic Guidance & Policy author view publishing facility-specific non-PHI instructions.
- **`src/components/northstar/AdminConsoleView.tsx`** — Governance & QA dashboard:
  - **Chatbot QA Runner**: One-click 6-scenario automated verification suite + custom regression test builder (`qaCases`) persisted to `qaRuns`.
  - **Hospitals & Requests**: Approve/reject hospital requests, create facilities, approve/suspend hospitals, and authorize staff emails.
  - **Users & Roles**: Directory view with Admin role grant/revoke controls.
  - **Audit & Policies**: Non-PHI safety event inspector (`safetyEvents`) and global/facility clinic policy oversight.

### 2.4 Firebase Architecture & Security (`src/lib/`, `firestore.rules`, `firebase-blueprint.json`)

- **Project:** `tactical-system-n4cnq` (Database ID: `ai-studio-northstarnavigat-4b9eb83c-394f-4d44-898f-58adaa93a8fd`)
- **Bootstrapped Primary Admin:** `karlstark651@gmail.com`
- **14 Firestore Collections Defined & Rule-Enforced:**
  1. `users/{userId}` — Profile, preferred scenario, plain-language flag, and role.
  2. `admins/{userId}` — Explicit admin privilege grants.
  3. `hospitals/{hospitalId}` — Approved/pending/suspended clinical facilities & staff allowlists.
  4. `hospitalStaff/{userId}` — Verified active/revoked staff-to-hospital bindings.
  5. `hospitalRequests/{userId}` — Clinician onboarding requests awaiting admin review.
  6. `hospitalRecords/{recordId}` — Structured patient care records (staff-scoped writes; patient email-matched reads).
  7. `clinicPolicies/{policyId}` — Global & facility non-PHI navigation guidance.
  8. `sessions/{sessionId}` & `sessions/{sessionId}/messages/{messageId}` — Conversation threads with atomic parent existence checks.
  9. `visitQuestions/{questionId}` — Saved care-team agenda questions.
  10. `homeCheckIns/{checkInId}` — Patient-logged vital/symptom check-ins.
  11. `careMemories/{memoryId}` — Patient-managed persistent preferences/notes.
  12. `safetyEvents/{eventId}` — Non-PHI emergency/refusal audit events.
  13. `qaCases/{caseId}` — Admin custom QA test definitions.
  14. `qaRuns/{runId}` — Admin live QA execution history.
- **Auth Context (`src/lib/auth-context.tsx` & `src/lib/firebase.ts`):** Google popup sign-in, verified email enforcement, automatic user profile sync, monotonic request guards preventing stale async role overwrites, automatic matching of pre-approved hospital staff emails to `/hospitalStaff/{uid}`, and `clearPersonalData` / `deleteAccount` (requiring `reauthenticateWithGoogle` before deleting Firestore documents and calling `deleteAuthUser`).

---

## 3. Security Hardening Summary

A comprehensive security audit reviewed 22 core files across Firestore rules, server routes, auth/role flows, UI privacy, and npm dependencies. **9 verified issues were fixed and re-verified** (full PoC details in `walkthrough.md`):

- Blocked suspended hospital staff from listing `hospitalRecords` or deleting `clinicPolicies`.
- Prevented revoked staff from self-reactivating `/hospitalStaff/{uid}` links.
- Enforced server-verified uploader UID & email integrity on hospital record creation and edits.
- Added sliding-window rate limiting, strict payload byte caps, security headers, and sanitized XML-style prompt data wrappers on `/api/chat` and `/api/tts`.
- Expanded deterministic dosing refusal patterns (`amlodipine`, `methotrexate`, `tamoxifen`, `prednisone`, `ibuprofen`, `naproxen`, `"Can I skip..."`, `"Can I take two..."`).
- Cleared in-memory PHI, drafted hospital forms, audio playback, and admin QA results upon sign-out or account switch, and eliminated async role-fetch race conditions.
- Upgraded `zod` to `^4.6.7`, resolving a high-severity dependency advisory (`0` remaining vulnerabilities).

---

## 4. Verification & Test Coverage

| Verification Layer                     | Command / Tool                                                    | Verified Result                                                                                                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Core Engine Unit Tests**             | `src/lib/northstar-engine.test.ts`                                | Passed (9 tests: emergency gate, scope refusal, auto-topic scoring, retrieval ranking, streaming JSON extraction, recovery checklist)                                                              |
| **Account Privacy Guardrail Tests**    | `src/lib/account-privacy.test.ts`                                 | Passed (5 tests: `CLEAR`/`DELETE` validation, Primary Admin lock, Secondary Admin & Staff warnings, record counts, 400-write batch chunking)                                                       |
| **Server Security Unit Tests**         | `src/server/security.test.ts`                                     | Passed (4 tests: rate-limit enforcement & isolation, payload byte limit `413`, tag/control-char sanitization, security headers)                                                                    |
| **Firestore Rules Security Suite**     | `firestore.rules.test.ts` + `eslint firestore.rules`              | Passed (17 adversarial RBAC & integrity scenarios + 0 rules lint issues)                                                                                                                           |
| **TypeScript & Code Quality**          | `tsc --noEmit`, `compile_applet`, `lint_applet`                   | Passed (0 TypeScript errors, 0 ESLint errors, Vite + Nitro production build succeeded with 0 directive warnings)                                                                                   |
| **Dependency Vulnerability Scan**      | `bun audit`                                                       | Passed (0 vulnerabilities across 652 packages)                                                                                                                                                     |
| **Live Runtime & Deployed URL Checks** | `POST /api/chat` + `https://northstar-navigator-guide.ai.studio/` | Verified HTTP `200` on live site, `0` console errors, deterministic emergency/refusal gates (`modelBypassed: true`), security headers (`nosniff`, `Referrer-Policy`), and Option C bundle deployed |
| **Firestore Rules Deployment**         | `deploy_firebase`                                                 | Deployed cleanly to live project `tactical-system-n4cnq`                                                                                                                                           |

---

## 5. Pushing to GitHub (`NorthStar_upgraded`)

Environment files containing secrets (`.env`, `.env.local`) and build outputs (`node_modules/`, `dist/`, `.output/`, `.tanstack/`) are excluded via `.gitignore`, while the complete source tree, `PRD.md`, `BUILD_REPORT.md`, `walkthrough.md`, `security_spec.md`, `firebase-blueprint.json`, and `firestore.rules` are ready to sync via the AI Studio **GitHub** workspace panel into a new repository named **`NorthStar_upgraded`**.
