# Northstar — Post-Diagnosis Care-Navigation Companion (Upgraded)

> A full-stack TypeScript care-navigation companion built with **React 19 · TanStack Start · Google Gemini (`@google/genai`) · Firebase Auth & Cloud Firestore**. Helps recently diagnosed patients understand labs, medications, and next steps in plain language—**strictly information and care navigation, never medical diagnosis or dosing advice.**

[![Live App](https://img.shields.io/badge/Live_App-Northstar_Upgraded-14524b?style=for-the-badge)](https://ais-pre-nohmkodpwmwkt5zhz2mdmk-1030709590256.asia-southeast1.run.app)
&nbsp;
[![Case Study PDF](https://img.shields.io/badge/Full_Case_Study-PDF-8a6414?style=for-the-badge)](./Northstar_Case_Study.pdf)
&nbsp;
[![PRD](https://img.shields.io/badge/Product_Spec-PRD.md-2c4a47?style=for-the-badge)](./PRD.md)

`General auto-adaptive chat` · `Pre-model 911/988 & dosing gates` · `Hospital Portal & Admin QA` · `Firebase RBAC (14 collections)` · `store: false` · `Synthetic demo data · Not medical advice`

---

## What's Inside This Upgraded Build

Northstar has been completely rebuilt from a static prototype into a unified full-stack application with server-side Gemini endpoints, Firebase persistence, independent clinical collaboration portals, and verified defense-in-depth security:

- **Auto-Adaptive General Companion (`Companion` tab):** Adapts automatically to the patient's question, prior chat turns, between-visit home check-ins, persistent care memory notes, clinic policy notes, and any hospital-uploaded care summary matched to their verified email—with real-time SSE streaming and natural read-aloud audio (`POST /api/tts`).
- **Deterministic Pre-Model Safety Rails:** Medical emergencies (911) and crisis language (988), plus medication dosing/diagnostic demands, are caught deterministically on the server *before* calling Gemini (`modelBypassed: true`).
- **Visit Prep & Recovery Hub (`Visit prep` tab):** Printable/copyable care-team question checklist, auto-generated recovery timeline synthesized from hospital summaries, and home health check-in logs.
- **Vetted Knowledge Library (`Library` tab):** 22 curated educational guides and 11 plain-English glossary definitions across 6 clinical and navigation domains.
- **Independent Hospital Portal (`Hospital` tab):** Separate Google-verified workflow allowing approved hospital clinicians to manage structured patient care summaries and publish non-PHI clinic guidance policies asynchronously from the chatbot.
- **Admin Governance & Chatbot QA Console (`Admin` tab):** Built-in 6-case live UI chatbot verification suite + custom regression cases persisted to Firestore (`/qaRuns`, `/qaCases`), hospital onboarding approvals, user role management, and non-PHI safety event logs.

| Component | Stack / Details |
|---|---|
| **Frontend** | React 19, TanStack Start / Router, Tailwind CSS v4, Web Speech API dictation |
| **Server Runtime** | Nitro Node server (`src/server.ts`) hosting `POST /api/chat` (SSE + JSON) & `POST /api/tts` |
| **AI Models** | Google Gemini via `@google/genai` (`gemini-helium` chat + `gemini-3.8-flash-lite-tts` audio, `store: false`) |
| **Database & Auth** | Firebase Authentication (verified Google accounts) & Cloud Firestore (14 RBAC collections) |
| **Repository** | [`github.com/manojkumarpm651-hub/NorthStar_Upgraded`](https://github.com/manojkumarpm651-hub/NorthStar_Upgraded) |
| **Live Preview** | [Northstar Upgraded App](https://ais-pre-nohmkodpwmwkt5zhz2mdmk-1030709590256.asia-southeast1.run.app) |

---

## System Architecture

![Northstar Upgraded System Architecture](./assets/architecture.png)

`Browser Workspace → Rate Limiter & Payload Caps → Pre-Model 911/988 & Dosing Gates → Topic & Retrieval Engine → Tagged Prompt Isolation → Gemini (store: false) → Verified Citations + Firestore RBAC Sync`

---

## Live Screenshots

| Grounded Reply & Trace | Deterministic Scope Refusal | Pre-Model 911 Emergency Gate |
|---|---|---|
| ![Grounded Companion](./assets/grounded-companion.png) | ![Scope Refusal Gate](./assets/refusal-gate.png) | ![Emergency 911 Gate](./assets/emergency-gate.png) |
| Auto-topic inference + allowlisted citations | Dosing change blocked in `2 ms` (no LLM call) | Urgent symptom route in `3 ms` (`modelBypassed`) |

| Visit Prep & Checklists | Vetted Knowledge Library |
|---|---|
| ![Visit Prep](./assets/visit-prep.png) | ![Knowledge Library](./assets/library-view.png) |
| Care-team questions, timelines & check-ins | 22 curated guides + 11 glossary definitions |

---

## Security & Verification

- **Firestore RBAC:** Default-deny catch-all, verified Google email enforcement (`email_verified == true`), strict field allowlists (`hasOnly`), server timestamps (`request.time`), hospital suspension/revocation checks, and uploader attribution locks across all 14 collections ([`firestore.rules`](./firestore.rules) & [`security_spec.md`](./security_spec.md)).
- **Server API Protections:** Server-only `GEMINI_API_KEY`, `store: false`, bounded per-IP sliding-window rate limits (`429`), pre-parse payload byte limits (`413`), XML tag/control-character sanitization on untrusted context blocks, and security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`).
- **Shared-Browser Hygiene:** Signing out or switching accounts clears in-memory chat history, audio playback, drafted hospital forms, and admin QA outputs.
- **Verified Checks:** `27/27` automated tests passing across core safety/retrieval engine, API security guards, and Firestore security rules; `0` TypeScript errors; `0` ESLint errors; `0` dependency vulnerabilities (`bun audit`). Full PoC summary in [`walkthrough.md`](./walkthrough.md).

---

## Project Documentation & Structure

- [`Northstar_Case_Study.pdf`](./Northstar_Case_Study.pdf) — Full rebuilt case study PDF with live screenshots and architecture
- [`PRD.md`](./PRD.md) — Product Requirements Document covering personas, functional specs, and non-functional safeguards
- [`BUILD_REPORT.md`](./BUILD_REPORT.md) — Complete engineering build report & module inventory
- [`walkthrough.md`](./walkthrough.md) — Security audit summary & verification traces
- [`security_spec.md`](./security_spec.md) & [`firestore.rules`](./firestore.rules) — Database RBAC rules & adversarial test specification
- [`firebase-blueprint.json`](./firebase-blueprint.json) — Schema blueprint for all 14 Firestore collections
- `src/` — Application source (`src/server.ts`, `src/server/`, `src/lib/`, `src/routes/`, `src/components/northstar/`, `src/data/`)

---

## Local Development

1. Copy `.env.example` to `.env` and set your server-side `GEMINI_API_KEY`.
2. Install dependencies and start the dev server on port `3000`:

```bash
bun install
bun run dev
```

---

## Disclaimer

Northstar is an independent demonstration and educational navigation prototype operating on **synthetic patient scenarios**. It is **not a medical device, not clinical software, and not a substitute for professional medical care.**
