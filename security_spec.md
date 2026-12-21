# Northstar Firestore Security Specification

## 1. Data Invariants

1. **Strict Owner & Role Isolation**: Every `Session`, `ChatMessage`, and `VisitQuestion` belongs strictly to `request.auth.uid` with a verified email (`request.auth.token.email_verified == true`).
2. **Three-Point Triangulated Two-Tier Admin Hierarchy (Primary vs. Secondary)**:
   - **Primary Admin** (`isPrimaryAdmin()`): Strictly anchored to verified email `karlstark651@gmail.com`. Holds complete root authority across all collections, including `/admins/{uid}`, `/users/{uid}`, `/hospitalRecords/{recordId}`, hospital suspension/deletion, and audit/QA/policy deletion. Primary Admin cannot be revoked.
   - **Secondary Admin** (`isSecondaryAdmin()`): Explicitly granted by Primary Admin via immutable `/admins/{uid}` documents (`tier: "secondary"`). Scoped strictly to operational QA & onboarding: can read/create `/qaRuns` and `/qaCases`, review/approve `/hospitalRequests` (and create `approved` `/hospitals` + initial `/hospitalStaff` link), add `staffEmails` on approved hospitals, create/update `/clinicPolicies`, and read `/safetyEvents`.
   - **Hard Secondary Admin Boundaries**: Secondary Admins have **ZERO access** (`get`, `list`, `create`, `update`, `delete` all return `PERMISSION_DENIED`) to `/hospitalRecords`, cannot list or read other users' `/users` PII, cannot grant/revoke `/admins`, cannot suspend or delete `/hospitals`, and cannot delete `/qaRuns`, `/qaCases`, `/clinicPolicies`, or `/safetyEvents`.
3. **Privilege Escalation Prevention**: Users cannot assign themselves `admin` or `hospital` roles on `/users/{userId}` or `/admins/{userId}`. Only `isPrimaryAdmin()` can write to `/admins/{userId}`, and `AdminGrant.tier` is locked strictly to `'secondary'`.
4. **Hospital Staff Isolation**: A hospital staff account (`/hospitalStaff/{uid}`) can only read, list, create, update, or delete `/hospitalRecords/{recordId}` belonging to their own approved `hospitalId`. Cross-hospital or suspended-hospital reads/writes return `PERMISSION_DENIED`.
5. **Patient-Email Matching on Hospital Records**: Authenticated patients can read/list only `/hospitalRecords` where `patientEmail == request.auth.token.email.lower()` and `email_verified == true`. Patients cannot create, modify, or delete hospital-uploaded records.
6. **Patient Check-ins & Care Memory Isolation**: `/homeCheckIns/{checkInId}` and `/careMemories/{memoryId}` belong strictly to `ownerId == request.auth.uid` on read and write.
7. **Clinic Policy Scoped Authoring**: `/clinicPolicies/{policyId}` allows non-PHI reads by signed-in users, while creation/edits require `isAnyAdmin()` or an active hospital staff member whose `hospitalId` matches their approved facility; deletion requires `isPrimaryAdmin()` or owning active hospital staff.
8. **Master Gate, Immutability, & Strict Schema Bounds**: Subcollection `/sessions/{sessionId}/messages/{messageId}` enforces atomic parent verification (`existsAfter`/`getAfter`). All strings have `.size()` limits, arrays are bounded, and `createdAt`/`updatedAt` must equal `request.time`.
9. **Self-Service Data Erasure & Account Deletion Without Hospital Record Tampering**: Signed-in users can clear their own `sessions` (deleting child `messages` before parent session documents to satisfy ownership checks), `visitQuestions`, `homeCheckIns`, `careMemories`, `safetyEvents`, `hospitalRequests/{uid}`, and `users/{uid}` in chunked batches (`<= 400` writes), while clinic-managed `/hospitalRecords` remain strictly non-deletable by patients and automatically re-match if the patient signs in again later. Account deletion requires fresh Google re-authentication before any Firestore writes, and Primary Admin self-deletion is blocked.

## 2. Adversarial Payloads (Dirty Dozen + Two-Tier Admin RBAC)

1. **Identity Spoofing on Session**: User `alice` creates `/sessions/s1` with `ownerId: "bob"`. Expected: `PERMISSION_DENIED`.
2. **Email Spoofing / Unverified Token**: Request with `email_verified: false` (even matching primary admin email) attempts admin/user operations. Expected: `PERMISSION_DENIED`.
3. **Privilege Escalation on Profile**: Patient `alice` writes `/users/alice` with `role: "admin"` or updates `role` to `"hospital"`. Expected: `PERMISSION_DENIED`.
4. **Unauthorized Admin Grant**: Non-admin or Secondary Admin attempts to write `/admins/alice` or delete `/admins/other`. Expected: `PERMISSION_DENIED`.
5. **Secondary Admin Accessing `/hospitalRecords`**: Secondary Admin (without matching `patientEmail` or facility `staffLink`) attempts `get`, `list`, `create`, `update`, or `delete` on `/hospitalRecords`. Expected: `PERMISSION_DENIED`.
6. **Secondary Admin Escalation / Destructive Actions**: Secondary Admin attempts to list `/users`, suspend/delete `/hospitals`, or delete `/qaCases`, `/qaRuns`, `/clinicPolicies`, or `/safetyEvents`. Expected: `PERMISSION_DENIED`.
7. **Cross-Hospital Record & Policy Tampering**: Staff at `hosp_a` creates or updates a `/hospitalRecords/rec_1` or `/clinicPolicies/pol_1` with `hospitalId: "hosp_b"`. Expected: `PERMISSION_DENIED`.
8. **Patient Modifying Hospital Record or Policy**: Patient `alice` attempts to create/update/delete `/hospitalRecords/rec_alice` or `/clinicPolicies/pol_1`. Expected: `PERMISSION_DENIED`.
9. **Cross-Patient Check-in & Memory Leakage**: User `bob` attempts to read or create `/homeCheckIns` or `/careMemories` with `ownerId: "user_alice"`. Expected: `PERMISSION_DENIED`.
10. **Cross-Tenant Message Injection**: User `alice` writes to `/sessions/bob_session/messages/m1`. Expected: `PERMISSION_DENIED`.
11. **Shadow Field Injection**: Extra field (`isVerified: true`) on `VisitQuestion`, `HomeCheckIn`, `AdminGrant`, or `HospitalPatientRecord`. Expected: `PERMISSION_DENIED`.
12. **ID Poisoning & Payload Bloat**: 200-char ID, `../admin` ID, or `careSummary` > 2,000 chars. Expected: `PERMISSION_DENIED`.
13. **Non-Admin Chatbot QA Injection**: Non-admin attempts to read or write `/qaRuns/qa_1` or `/qaCases/qc_1`. Expected: `PERMISSION_DENIED`.
14. **Client Timestamp Forgery**: Creating a `HospitalPatientRecord`, `HomeCheckIn`, or `Session` with backdated `createdAt`. Expected: `PERMISSION_DENIED`.
