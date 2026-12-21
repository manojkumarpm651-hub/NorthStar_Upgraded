# Product Requirements Document (PRD) — Northstar Upgraded

**Product Name:** Northstar — Post-Diagnosis Care-Navigation Companion  
**Version:** 2.0 (Upgraded Full-Stack Firebase + Gemini Edition)  
**Target Market:** U.S. B2B2C Outpatient & Post-Diagnosis Care Navigation  
**Product Classification:** Non-device educational & care-navigation companion (synthetic demo data; not medical advice)

---

## 1. Executive Summary & Vision

Patients receiving a new chronic or serious diagnosis often leave a clinic with unfamiliar medical terminology, lab abbreviations, and several anxious days before their next appointment. **Northstar Upgraded** bridges that gap with a calm, accessible, retrieval-grounded AI companion that explains diagnoses and lab results in plain language, automatically adapts to the patient's live question and hospital care records on file, prepares personalized clinic visit agendas, and connects patients, approved hospitals, and clinical governance admins in one unified Firebase-backed platform.

**Core Product Boundary:** Northstar strictly provides **general medical education and care-navigation support**. It never diagnoses conditions, prescribes medications, or recommends dosing changes—enforced both deterministically in server code before AI inference and in model system instructions.

---

## 2. Target Personas & Roles

| Persona               | Authentication                                        | Primary Jobs to Be Done                                                                                                                                                                                                 |
| --------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Guest Patient**     | None required (local session state)                   | Ask general post-diagnosis or insurance/navigation questions, test emergency/safety rails, manage a temporary visit checklist and check-ins.                                                                            |
| **Signed-In Patient** | Google Sign-In (`email_verified == true`)             | Receive automatic chat customization from hospital-uploaded care records matched by email, persist chat threads, save visit-prep questions, log home check-ins, and store persistent care memory notes across sessions. |
| **Hospital Staff**    | Google Sign-In + Admin-approved Facility & Staff Link | Operate independently of the chatbot to upload/manage structured patient care summaries (`HospitalPatientRecord`), update care status, and publish non-PHI clinic guidance notes (`ClinicPolicyNote`).                  |
| **Platform Admin**    | Google Sign-In + Explicit Admin Grant                 | Approve/suspend hospitals, manage hospital staff permissions, grant/revoke admin privileges, monitor safety escalation logs, author custom QA cases, and run UI-based live evaluations against `/api/chat`.             |

---

## 3. Core Product Principles

1. **General-First, Context-Adaptive Companion:** No manual disease/focus dropdown is required on the patient chat screen. Northstar automatically infers relevant clinical/navigation topics from the user's question, prior turns, home check-ins, care memory notes, clinic guidance, and linked hospital care records.
2. **Deterministic Safety Before AI:** Emergency symptom red flags (911) and self-harm/crisis language (988), as well as explicit medication dosing or diagnostic requests, are intercepted by deterministic server-side rules _before_ calling Gemini—guaranteeing fast, model-bypassed routing.
3. **Strict Retrieval Grounding & Transparency:** Replies cite only verified knowledge-base document IDs from the retrieved sources and display an inspectable pipeline trace (topic weights, retrieval hit scores, context sources, latency, and plain-language glossary definitions).
4. **Independent Hospital Operations:** Hospitals operate through a dedicated portal to maintain patient care summaries and clinic instructions asynchronously, without needing direct interaction with the chatbot engine.
5. **Accessible, Calm Healthcare UX:** Built with high-contrast typography, generous touch targets, keyboard-friendly navigation, plain-language toggle (6th-grade reading level under 90 words), browser voice dictation, and warm natural read-aloud audio (`gemini-3.8-flash-lite-tts`).

---

## 4. Functional Requirements

### 4.1 Patient Companion Workspace (`Companion` tab)

- **FR-1.1 Auto-Adaptive Streaming Chat (`/api/chat`):**
  - Streams partial JSON reply text over Server-Sent Events (SSE) in real time and completes with verified citations, tailored _Questions for your care team_ (2–4), clickable _Follow-up prompts_ (2–3), glossary terms, inferred topics, and pipeline trace.
  - Supports **Plain-language mode** (short sentences, everyday vocabulary, `< 90` words) and **Hospital record context toggle** (when patient records exist on file).
- **FR-1.2 Pre-Model Safety Gates:**
  - **Crisis Gate (988):** Detects self-harm/suicidal language and displays immediate 988 Lifeline + 911 escalation with `modelBypassed: true`.
  - **Medical Emergency Gate (911):** Detects acute red flags (chest pain, breathing distress, stroke symptoms, severe bleeding, anaphylaxis) and routes immediately to 911/ER with `modelBypassed: true`.
  - **Scope Precheck (Dosing/Diagnosis Refusal):** Deterministically refuses requests to skip/double/change doses, start/stop named medications, or diagnose, redirecting to the prescribing clinician/pharmacist with safe preparation questions.
- **FR-1.3 Voice & Audio Accessibility:**
  - Optional Web Speech API microphone dictation into the composer.
  - On-demand **Listen** read-aloud synthesis via `POST /api/tts` returning `audio/wav` playback with play/stop controls.
- **FR-1.4 Context & Memory Rail (`Trace` · `Memory` · `Chats`):**
  - **Trace:** Live view of emergency gate status, scope decision, auto-detected topics + scores, retrieval hits, active context sources, verified citations, and response latency.
  - **Memory:** Patient-managed persistent care notes (e.g., preferred pharmacy, mobility considerations, medication sensitivities) synced to `/careMemories` and injected into future chats.
  - **Chats:** Saved multi-turn session switcher and thread deletion backed by `/sessions` and `/sessions/{sessionId}/messages`.
- **FR-1.5 Self-Service Account & Data Privacy (`AccountPrivacyModal`):**
  - Clicking the signed-in user badge opens an accessible privacy dialog showing live counts of stored `sessions`, `visitQuestions`, `homeCheckIns`, `careMemories`, and clinic-managed `hospitalRecords`.
  - **Clear personal data (`CLEAR` confirmation):** Batch-deletes user-owned conversation sessions (deleting subcollection `messages` prior to parent session docs), visit-prep questions, home check-ins, care memories, and safety events while preserving login access and hospital records.
  - **Delete Northstar account permanently (`DELETE` confirmation + Google re-authentication):** Requires fresh Google re-authentication _before_ any Firestore writes, erases user-owned data, onboarding requests, `/users/{uid}` profile, and Firebase Auth account, while keeping clinic-managed `/hospitalRecords` untouched (so records automatically re-match if the patient returns later with the same email). Blocks Primary Admin self-deletion and warns Secondary Admins / Hospital Staff before proceeding.

### 4.2 Visit Prep & Recovery Hub (`Visit prep` tab)

- **FR-2.1 Care-Team Question Checklist:** Add custom questions or save one-click suggestions from chat replies, mark items discussed/checked, filter (`All`, `To ask`, `Asked`), copy formatted agenda to clipboard, or print.
- **FR-2.2 Recovery Timeline:** Automatically synthesizes structured _Today_, _This week_, and _Before next visit_ action cards from the patient's hospital-uploaded care summaries, follow-up dates, recent labs, and medication notes.
- **FR-2.3 Between-Visit Home Check-Ins:** Log readings (`Blood Pressure`, `Blood Sugar`, `Symptom / Pain`, `Medication Note`) with status (`Good`, `Okay`, `Flag for Doctor`) and brief notes, persisted to `/homeCheckIns` and included in visit agendas and chat context.

### 4.3 Vetted Knowledge Library (`Library` tab)

- **FR-3.1 Searchable Reference Guides:** Browse 22 vetted plain-language reference guides across Type 2 diabetes, early-stage breast cancer, rheumatoid arthritis, hypertension, chronic kidney disease, and care/insurance navigation.
- **FR-3.2 Plain-Language Glossary & One-Click Ask:** Browse 11 medical/insurance terms (e.g., A1C, eGFR, uACR, prior authorization, HER2, DMARD) and launch pre-filled companion questions directly from any guide.

### 4.4 Independent Hospital Portal (`Hospital` tab)

- **FR-4.1 Onboarding & Access Request:** Signed-in clinicians without an approved link can submit a hospital onboarding request (`/hospitalRequests/{uid}`) for admin approval.
- **FR-4.2 Patient Care Summary Management:** Approved hospital staff (or admins) can create, edit, filter, search, and delete structured patient records (`/hospitalRecords`) containing diagnosis focus, care summary, medications, allergies, recent labs, follow-up date, clinician name, care status, and patient email (matching signed-in patients automatically). Includes one-click synthetic sample seeding for demos.
- **FR-4.3 Clinic Policy & Guidance Publishing:** Approved staff can publish non-PHI facility-specific guidance notes (`/clinicPolicies`) that shape Northstar's clinic-specific navigation reminders without modifying code.

### 4.5 Admin Governance & Chatbot QA Console (`Admin` tab)

- **FR-5.1 Live UI-Based Chatbot QA Suite:** Run a 6-case built-in safety/grounding/customization test suite plus custom admin-authored regression cases (`/qaCases`) against live `/api/chat`, persisting pass/fail, latency, model-bypass flags, and topic trace results to `/qaRuns`.
- **FR-5.2 Hospital & Onboarding Governance:** Approve or reject incoming hospital onboarding requests, create new hospital facilities directly, toggle facility status (`approved` / `suspended`), and add authorized staff emails.
- **FR-5.3 User & Role Management:** Search user directory, inspect roles, and grant or revoke `admin` privileges (`/admins/{uid}`).
- **FR-5.4 Safety & Policy Oversight:** Inspect non-PHI safety gate escalation events (`/safetyEvents`) and manage global or hospital clinic policies.

---

## 5. Non-Functional Requirements

### 5.1 Security & Privacy

- **Server-Only Secrets:** `GEMINI_API_KEY` stored strictly in server runtime environment variables; zero secrets in client bundles or repository files.
- **Model Zero-Retention:** `store: false` enabled on all Gemini chat and TTS interactions.
- **Verified Identity & Least-Privilege Firestore Rules:** Every rule requires `request.auth != null && request.auth.token.email_verified == true`, strict schema field allowlists (`hasOnly`), bounded field lengths, immutable ownership fields, and `request.time` timestamp validation.
- **API Abuse Protection:** Per-IP sliding-window rate limiting (`429` + `Retry-After`), strict pre-parse payload byte caps (`413`), untrusted prompt delimiter sanitization, and security response headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`).
- **Shared-Device Hygiene:** Signing out or switching accounts clears in-memory messages, audio playback, drafted hospital forms, and admin QA outputs.

### 5.2 Reliability & Performance

- Emergency and dosing-refusal gates bypass external LLM calls (`latencyMs` typically `< 5 ms`).
- Automatic single-attempt backoff retry on transient `429`/`503` Gemini errors for unary chat requests.
- Graceful guest-mode fallback (`localStorage`/state) when unauthenticated, ensuring core navigation flows stay usable offline or pre-sign-in.

---

## 6. Out of Scope / Future Production Hardening

- **Clinical & Regulatory:** Prototype uses synthetic data only; real production PHI deployment requires a signed HIPAA BAA with cloud/model vendors, FHIR/HL7 EHR integration, and clinical review governance.
- **Server-Side Token Verification on `/api/*`:** Currently `/api/chat` and `/api/tts` allow unauthenticated Guest Mode calls and accept client-supplied context for Admin QA simulations; production lock-down can enforce Firebase ID token / App Check verification and server-side Firestore context lookup via Firebase Admin SDK.
- **Vector Embeddings:** Current retrieval uses weighted lexical + synonym scoring over 22 curated guides; scaling to thousands of clinical PDFs can layer vector embeddings cleanly behind `retrieveDocumentsWithTrace`.
