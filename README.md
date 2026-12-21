# Northstar — Post-Diagnosis Care-Navigation Companion (Upgraded)

> A full-stack TypeScript care-navigation companion — **rebuilt end-to-end** on React 19, TanStack Start, Google Gemini (`@google/genai`), and Firebase Auth & Cloud Firestore.
> Helps recently diagnosed patients understand labs, medications, and next steps in plain, sourced language — **strictly information and navigation, never diagnosis or treatment advice.**

[![Live App](https://img.shields.io/badge/Live_App-Northstar_Upgraded-14524b?style=for-the-badge)](https://northstar-navigator-guide.ai.studio/)
&nbsp;
[![Case Study PDF](https://img.shields.io/badge/Full_Case_Study-PDF-8a6414?style=for-the-badge)](./Northstar_Case_Study.pdf)
&nbsp;
[![Test Report PDF](https://img.shields.io/badge/Test_Report-58%2F58_Passing-1b6b52?style=for-the-badge)](./Northstar_Test_Report.pdf)

`Auto-adaptive general companion` · `Pre-model 911/988 & dosing gates` · `Hospital Portal & Admin QA` · `Firebase RBAC (14 collections)` · `Self-service privacy controls` · `58 / 58 tests pass` · `Synthetic data · Not medical advice`

---

## TL;DR

In the U.S., a new diagnosis often ends with a label, unfamiliar lab abbreviations, and anxious days before a follow-up visit. **Northstar Upgraded** replaces manual topic pickers with an **auto-adaptive care companion** that tailors grounded explanations, _Questions for your care team_, and recovery checklists to the patient's question, between-visit home check-ins, persistent care memories, clinic guidance, and hospital-uploaded care plans matched automatically by verified email — while staying strictly on the non-device side of **information and navigation, never diagnosis or treatment advice.**

What makes this upgrade production-grade in architecture:

- **Deterministic pre-model safety gates** intercept medical red flags (`911`), self-harm crises (`988`), and explicit medication dosing/diagnostic demands _before Gemini is called_ (`1 ms`, `modelBypassed: true`).
- **Retrieval-grounded streaming replies (`POST /api/chat`)** cite only verified document IDs from retrieved sources, expose live pipeline trace scores, and support natural read-aloud WAV audio (`POST /api/tts`).
- **Independent Hospital Portal & Admin QA Console** separate hospital care-summary workflows from the chatbot while giving admins a live UI-based chatbot test runner, hospital onboarding approvals, role management, and non-PHI safety logs.
- **Defense-in-depth Firebase & API security** verified across **58 / 58 tests** (unit engine, self-service privacy guardrails, API rate limits/payload caps, 17 adversarial Firestore RBAC rules, live API integration, and headless browser UI/accessibility/mobile checks).

|                          |                                                                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Evolution**            | Rebuilt from an earlier Lovable + Make.com + Supabase prototype into a unified TypeScript full-stack platform                                                                          |
| **Stack**                | React 19 · TanStack Start / Router · Nitro Node Server (`node .output/server/index.mjs`) · `@google/genai` (`gemini-helium` & `gemini-3.8-flash-lite-tts`) · Firebase Auth & Firestore |
| **Live App**             | [northstar-navigator-guide.ai.studio](https://northstar-navigator-guide.ai.studio/)                                                                                                    |
| **Repository**           | [`manojkumarpm651-hub/NorthStar_Upgraded`](https://github.com/manojkumarpm651-hub/NorthStar_Upgraded)                                                                                  |
| **Case Study & Reports** | [`Northstar_Case_Study.pdf`](./Northstar_Case_Study.pdf) · [`Northstar_Test_Report.pdf`](./Northstar_Test_Report.pdf) · [`PRD.md`](./PRD.md) · [`BUILD_REPORT.md`](./BUILD_REPORT.md)  |

---

## Built vs. Designed (Honest Scope)

This is a **real, full-stack running application on synthetic patient scenarios** — it executes live Gemini Interactions API calls (`store: false`), synthesizes WAV audio, and enforces deployed Firestore RBAC rules. It uses synthetic scenarios and is not clinical software handling real HIPAA PHI.

| ✅ Built (Working Full-Stack App)                                                                                                            | 📐 Designed (Production Clinical Path)                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| General auto-adaptive SSE streaming chat + inline citation allowlist + Care Memory & Home Check-ins                                          | BAA-covered LLM / cloud environment for regulated patient PHI                                |
| Deterministic `911` / `988` emergency & dosing-refusal gates (`modelBypassed: true`, `1 ms` latency)                                         | Bidirectional FHIR / HL7 EHR sync from health-system registries                              |
| Google Verified Auth + 14 RBAC-enforced Firestore collections (deployed & adversarially tested)                                              | Server-side Firebase ID Token / App Check enforcement on `/api/*` replacing guest API access |
| Independent **Hospital Portal** (patient record CRUD + clinic guidance) & **Admin Console** (6-case live QA suite + custom regression tests) | Semantic pgvector / Vertex Vector Search over institution-specific clinical PDFs             |

---

## Architecture

The browser never holds AI credentials (`GEMINI_API_KEY`) and never calls Gemini directly. All model inference, rate limiting, payload size caps, prompt sanitization, and safety gates execute strictly server-side inside Nitro routes (`/api/chat`, `/api/tts`).

![Northstar Upgraded System Architecture](./assets/architecture.png)

`Browser Workspace → Rate Limiter & 32 KB/8 KB Caps → Pre-Model 911/988 & Dosing Gates → Weighted Auto-Topic & Retrieval Engine → Tagged Prompt Isolation → Gemini (store: false) → Allowlisted Citations + Cloud Firestore RBAC`

---

## It Works — Live Evidence

| Grounded Reply & Trace                                                         | Deterministic Scope Refusal                                        | Pre-Model 911 Emergency Gate                              |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------ | --------------------------------------------------------- |
| ![Grounded Companion](./assets/grounded-companion.png)                         | ![Scope Refusal Gate](./assets/refusal-gate.png)                   | ![Emergency 911 Gate](./assets/emergency-gate.png)        |
| Auto-topic inference (T2D + CKD), allowlisted citations, glossary & live trace | Dosing change refused deterministically in `2 ms` (model bypassed) | Urgent symptom route in `3 ms`, `Call 911` immediate card |

| Visit Prep & Recovery Hub                          | Vetted Knowledge Library                            | Independent Hospital & Admin Portals                |
| -------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------- |
| ![Visit Prep](./assets/visit-prep.png)             | ![Knowledge Library](./assets/library-view.png)     | ![Hospital Portal](./assets/hospital-portal.png)    |
| Checklist, auto recovery timeline & home check-ins | 22 curated guides + 11 plain-English glossary terms | Separate staff care-plan & admin governance portals |

**Full Test Suite Result: `58 / 58` Checks Passing (`100%`)** — covering engine unit tests (9), account privacy guardrails (5), API security guards (4), adversarial Firestore RBAC rules (17), live HTTP `/api/chat` & `/api/tts` integration tests (13), and headless Chromium browser E2E, keyboard focus, `390×844` mobile layout, and `prefers-reduced-motion` tests (10). See [`TEST_REPORT.md`](./TEST_REPORT.md) and [`Northstar_Test_Report.pdf`](./Northstar_Test_Report.pdf).

---

## Responsible AI & Security (The Centerpiece)

- **Deterministic Pre-Model Safety Rails:** Medical emergencies (`911`), mental-health crisis language (`988`), and dosing/diagnosis requests run in pure TypeScript _before_ Gemini is invoked—safety never depends on prompt luck.
- **Strict Hospital & Patient Isolation:** Hospital staff can only read, list, create, or update records for their currently `approved` hospital, cannot self-reactivate after revocation, and have uploader UID/email cryptographically enforced against `request.auth`. Patients only see records matching their verified lowercase email.
- **API Hardening & Zero Retention:** Server calls set `store: false`, strip control/XML delimiter characters from untrusted user/hospital context before wrapping inside explicit data tags, enforce per-IP sliding-window throttling (`429`) and pre-parse byte caps (`413`), and attach `X-Content-Type-Options: nosniff` + `Referrer-Policy`.
- **Self-Service Account & Data Privacy:** Signed-in users can open **Account and data privacy** from the header to **Clear personal data** (erases chats, visit-prep questions, home check-ins, and care memories after typing `CLEAR`) or **Delete Northstar account permanently** (requires typing `DELETE` and fresh Google re-authentication before removing user-owned documents and Firebase Auth login). Clinic-managed `/hospitalRecords` stay intact for the care team and automatically re-match if the patient returns later; Primary Admin self-deletion is blocked to prevent lockout.
- **Shared-Device Privacy & Accessibility:** Signing out clears in-memory chat threads, audio playback, drafted hospital forms, and QA outputs; UI supports plain-language mode (`<= 90` words), Web Speech dictation, and WAV read-aloud.

---

## Engineering Log (Key Upgrades & Fixes Verified)

| Challenge Discovered                                                                                         | Root Cause                                                                                                         | Resolution Implemented                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prototype relied on external Make webhooks & Supabase soft-secret auth                                       | Fragmented multi-vendor prototype lacked strict RBAC & streaming                                                   | Rebuilt natively on TanStack Start + Nitro `/api/chat` & `/api/tts` + Firebase Auth & 14 Firestore collections                                                                                                                                 |
| Suspended hospital staff could still `list` patient records                                                  | `allow get/create/update` checked `isApprovedHospital()`, while `allow list` omitted it                            | Added `isApprovedHospital(existing().hospitalId)` to `list` and `clinicPolicies` delete rules (`RBAC-12` verified)                                                                                                                             |
| Revoked staff could self-reactivate via profile link update                                                  | `hospitalStaff` owner update only checked email membership on hospital doc                                         | Added `existing().status == 'active'` check (`RBAC-13` verified)                                                                                                                                                                               |
| Common medications (`amlodipine`, `methotrexate`, `"Can I skip..."`) missed precheck                         | Initial regex targeted only generic pill/insulin phrasing                                                          | Expanded deterministic medication & action patterns cleanly without blocking educational queries                                                                                                                                               |
| Oversized bodies & delimiter tags reached prompt formatting                                                  | No pre-parse byte guard or XML tag escaping                                                                        | Added streaming byte-cap reader (`413`), per-IP rate limiter (`429`), and `wrapUntrustedBlock` sanitization                                                                                                                                    |
| Signing out left patient chat or hospital drafts visible in browser memory                                   | State reset only cleared Firestore subscriptions                                                                   | Added UID-transition cleanup clearing chat threads, audio playback, drafted hospital forms, and QA state                                                                                                                                       |
| Single-tier admin allowed any granted admin to browse all `/hospitalRecords`                                 | `isAdmin()` granted cross-hospital PHI access uniformly across all admins                                          | Implemented **3-Point Triangulated Two-Tier Admin RBAC** (`Primary Admin` vs `Secondary Admin`) blocking Secondary Admins from `/hospitalRecords`, `/users` PII, `/admins` grants, hospital suspension, and governance deletes (`RBAC-15..17`) |
| Patients had no self-service way to erase personal app history or delete login without risking clinic charts | No UI deletion flow existed; deleting auth alone left orphan user documents                                        | Added **Account & Data Privacy modal** (`CLEAR` personal history vs `DELETE` account with Google re-authentication prior to Firestore deletion) while preserving clinic-managed `/hospitalRecords` and blocking Primary Admin self-delete      |
| Published Nitro build returned `404` and logged third-party `"use client"` Rolldown warnings                 | `package.json` lacked `"start"` for `.output/server/index.mjs`, and Nitro omitted `MODULE_LEVEL_DIRECTIVE` ignores | Added `"start": "node .output/server/index.mjs"` to `package.json` and configured `nitro.rolldownConfig.onwarn` in `vite.config.ts`                                                                                                            |

---

## Known Limitations & Production Roadmap

- **Unauthenticated Guest Chat & QA Context:** `/api/chat` and `/api/tts` allow unauthenticated Guest Mode calls (protected by per-IP throttling) and accept client-supplied `hospitalContext` for Admin QA simulation. Production healthcare deployments should require verified Firebase ID tokens / App Check on `/api/*` and resolve hospital records server-side via Firebase Admin SDK.
- **Lexical Retrieval Scope:** Grounding uses weighted synonym + topic scoring over 22 vetted guides; enterprise scale can swap in vector embeddings behind `retrieveDocumentsWithTrace`.
- **Clinic Policies Read Scope:** Non-PHI `/clinicPolicies` notes are readable by verified signed-in users so facility guidance appears smoothly; admins/staff must never place PHI inside policy notes.
- **Firestore Array Bounds:** Due to Firestore rules lacking loops, bounded array validators check total list length and validate element `[0]` typing/length.

---

## Repository Contents

- [`Northstar_Case_Study.pdf`](./Northstar_Case_Study.pdf) — Complete upgraded Product & Engineering Case Study PDF
- [`Northstar_Test_Report.pdf`](./Northstar_Test_Report.pdf) & [`TEST_REPORT.md`](./TEST_REPORT.md) — Detailed 58-case test catalog & measured execution results
- [`PRD.md`](./PRD.md) & [`BUILD_REPORT.md`](./BUILD_REPORT.md) — Full Product Requirements Document & Architecture Build Report
- [`walkthrough.md`](./walkthrough.md) & [`security_spec.md`](./security_spec.md) — Security audit summary, PoC traces & adversarial rules spec
- [`firestore.rules`](./firestore.rules) & [`firebase-blueprint.json`](./firebase-blueprint.json) — Deployed Firestore security rules & 14-collection schema
- [`assets/`](./assets) — Live upgraded UI screenshots & architecture diagram
- `src/` — Full-stack application code (`src/server.ts`, `src/server/`, `src/lib/`, `src/routes/`, `src/components/northstar/`, `src/data/`)

---

## Disclaimer

Northstar is an independent demonstration and educational navigation prototype operating on **synthetic patient scenarios**. It is **not a medical device, not clinical software, and not a substitute for professional medical care.**
