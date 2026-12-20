# Northstar Firestore Security Specification

## 1. Data Invariants
1. **Strict Owner & Role Isolation**: Every `Session`, `ChatMessage`, and `VisitQuestion` belongs strictly to `request.auth.uid` with a verified email (`request.auth.token.email_verified == true`).
2. **Privilege Escalation Prevention**: Users cannot assign themselves `admin` or `hospital` roles on `/users/{userId}` or `/admins/{userId}`. Admin access requires either the bootstrapped verified admin email (`karlstark651@gmail.com`) or an admin-created document at `/admins/{uid}`.
3. **Hospital Staff Isolation**: A hospital staff account (`/hospitalStaff/{uid}`) can only read, list, create, update, or delete `/hospitalRecords/{recordId}` belonging to their own approved `hospitalId`. Cross-hospital reads/writes return `PERMISSION_DENIED`.
4. **Patient-Email Matching on Hospital Records**: Authenticated patients can read/list only `/hospitalRecords` where `patientEmail == request.auth.token.email.lower()` and `email_verified == true`. Patients cannot create, modify, or delete hospital-uploaded records.
5. **Admin-Only QA & Governance**: `/qaRuns/{runId}`, `/qaCases/{caseId}`, `/admins/{userId}`, `/users` list queries, and `/hospitalRequests` list queries are strictly restricted to `isAdmin()`.
6. **Patient Check-ins & Care Memory Isolation**: `/homeCheckIns/{checkInId}` and `/careMemories/{memoryId}` belong strictly to `ownerId == request.auth.uid` on read and write.
7. **Clinic Policy Scoped Authoring**: `/clinicPolicies/{policyId}` allows non-PHI reads by signed-in users, while creation/edits require either `isAdmin()` or an active hospital staff member whose `hospitalId` matches their approved facility.
8. **Master Gate, Immutability, & Strict Schema Bounds**: Subcollection `/sessions/{sessionId}/messages/{messageId}` enforces atomic parent verification (`existsAfter`/`getAfter`). All strings have `.size()` limits, arrays are bounded, and `createdAt`/`updatedAt` must equal `request.time`.

## 2. Adversarial Payloads (Dirty Dozen + RBAC)
1. **Identity Spoofing on Session**: User `alice` creates `/sessions/s1` with `ownerId: "bob"`. Expected: `PERMISSION_DENIED`.
2. **Email Spoofing / Unverified Token**: Request with `email_verified: false` (even matching admin email) attempts admin/user operations. Expected: `PERMISSION_DENIED`.
3. **Privilege Escalation on Profile**: Patient `alice` writes `/users/alice` with `role: "admin"` or updates `role` to `"hospital"`. Expected: `PERMISSION_DENIED`.
4. **Unauthorized Admin Grant**: Non-admin `alice` attempts to write `/admins/alice`. Expected: `PERMISSION_DENIED`.
5. **Cross-Hospital Record & Policy Tampering**: Staff at `hosp_a` creates or updates a `/hospitalRecords/rec_1` or `/clinicPolicies/pol_1` with `hospitalId: "hosp_b"`. Expected: `PERMISSION_DENIED`.
6. **Patient Modifying Hospital Record or Policy**: Patient `alice` attempts to create/update/delete `/hospitalRecords/rec_alice` or `/clinicPolicies/pol_1`. Expected: `PERMISSION_DENIED`.
7. **Cross-Patient Check-in & Memory Leakage**: User `bob` attempts to read or create `/homeCheckIns` or `/careMemories` with `ownerId: "user_alice"`. Expected: `PERMISSION_DENIED`.
8. **Cross-Tenant Message Injection**: User `alice` writes to `/sessions/bob_session/messages/m1`. Expected: `PERMISSION_DENIED`.
9. **Shadow Field Injection**: Extra field (`isVerified: true`) on `VisitQuestion`, `HomeCheckIn`, or `HospitalPatientRecord`. Expected: `PERMISSION_DENIED`.
10. **ID Poisoning & Payload Bloat**: 200-char ID, `../admin` ID, or `careSummary` > 2,000 chars. Expected: `PERMISSION_DENIED`.
11. **Non-Admin Chatbot QA Injection**: Non-admin attempts to read or write `/qaRuns/qa_1` or `/qaCases/qc_1`. Expected: `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Creating a `HospitalPatientRecord`, `HomeCheckIn`, or `Session` with backdated `createdAt`. Expected: `PERMISSION_DENIED`.
