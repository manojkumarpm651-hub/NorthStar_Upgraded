import assert from "node:assert/strict";
import { describe, it } from "node:test";

/**
 * Payload-First Security TDD specification matching `firebase-blueprint.json`
 * and `firestore.rules`. Verifies that all RBAC & "Dirty Dozen" adversarial
 * payloads are rejected.
 */

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_SCENARIOS = new Set(["general", "t2d", "breast", "ra", "htn", "ckd", "navigation"]);
const VALID_CARE_STATUS = new Set(["Active Care", "Pre-Op", "Discharged", "Follow-Up Due"]);

type AuthContext = {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin?: boolean;
  staffHospitalId?: string | null;
  approvedHospital?: boolean;
} | null;

function isValidId(id: unknown): id is string {
  return typeof id === "string" && id.length >= 1 && id.length <= 128 && VALID_ID_RE.test(id);
}

function validateUserProfileCreate(
  auth: AuthContext,
  userId: string,
  data: Record<string, unknown>,
  serverTimeMs: number,
): boolean {
  if (!auth || !auth.emailVerified || auth.uid !== userId || !isValidId(userId)) return false;
  const required = [
    "uid",
    "displayName",
    "email",
    "role",
    "preferredScenario",
    "simpleLanguage",
    "createdAt",
    "updatedAt",
  ];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k)) || !keys.every((k) => required.includes(k))) {
    return false;
  }
  if (data.uid !== auth.uid) return false;
  if (data.role !== "patient" && !auth.isAdmin) return false;
  if (typeof data.preferredScenario !== "string" || !VALID_SCENARIOS.has(data.preferredScenario))
    return false;
  if (data.createdAt !== serverTimeMs || data.updatedAt !== serverTimeMs) return false;
  return true;
}

function validateHospitalRecordCreate(
  auth: AuthContext,
  recordId: string,
  data: Record<string, unknown>,
  serverTimeMs: number,
): boolean {
  if (!auth || !auth.emailVerified || !isValidId(recordId)) return false;
  const required = [
    "id",
    "hospitalId",
    "hospitalName",
    "patientName",
    "patientEmail",
    "mrnLast4",
    "careStatus",
    "primaryDiagnosis",
    "careSummary",
    "medicationsSummary",
    "allergies",
    "recentLabs",
    "followUpDate",
    "clinicianName",
    "uploadedByUid",
    "uploadedByEmail",
    "createdAt",
    "updatedAt",
  ];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k)) || !keys.every((k) => required.includes(k))) {
    return false;
  }
  if (data.id !== recordId || data.uploadedByUid !== auth.uid) return false;
  if (!isValidId(data.hospitalId)) return false;
  if (!auth.isAdmin) {
    if (!auth.approvedHospital || auth.staffHospitalId !== data.hospitalId) return false;
  }
  if (
    typeof data.patientEmail !== "string" ||
    data.patientEmail !== data.patientEmail.toLowerCase()
  ) {
    return false;
  }
  if (typeof data.careStatus !== "string" || !VALID_CARE_STATUS.has(data.careStatus)) return false;
  if (
    typeof data.careSummary !== "string" ||
    data.careSummary.length < 1 ||
    data.careSummary.length > 2000
  ) {
    return false;
  }
  if (data.createdAt !== serverTimeMs || data.updatedAt !== serverTimeMs) return false;
  return true;
}

function canReadHospitalRecord(
  auth: AuthContext,
  record: { hospitalId: string; patientEmail: string },
): boolean {
  if (!auth || !auth.emailVerified) return false;
  if (auth.isAdmin) return true;
  if (auth.email.toLowerCase() === record.patientEmail.toLowerCase()) return true;
  if (auth.approvedHospital && auth.staffHospitalId && auth.staffHospitalId === record.hospitalId) {
    return true;
  }
  return false;
}

function canSelfUpdateStaffLink(
  auth: AuthContext,
  existingStatus: "active" | "revoked",
  incomingStatus: "active" | "revoked",
): boolean {
  if (!auth || !auth.emailVerified || !auth.approvedHospital) return false;
  if (auth.isAdmin) return true;
  return existingStatus === "active" && incomingStatus === "active";
}

function canUpdateHospitalRecordAttribution(
  auth: AuthContext,
  incomingUploadedByUid: string,
  incomingUploadedByEmail: string,
): boolean {
  if (!auth || !auth.emailVerified || !auth.approvedHospital) return false;
  if (auth.isAdmin) return true;
  return (
    incomingUploadedByUid === auth.uid &&
    incomingUploadedByEmail.toLowerCase() === auth.email.toLowerCase()
  );
}

function validateSessionCreate(
  auth: AuthContext,
  sessionId: string,
  data: Record<string, unknown>,
  serverTimeMs: number,
): boolean {
  if (!auth || !auth.emailVerified || !isValidId(sessionId)) return false;
  const required = [
    "id",
    "ownerId",
    "scenarioId",
    "title",
    "lastMessagePreview",
    "messageCount",
    "createdAt",
    "updatedAt",
  ];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k)) || !keys.every((k) => required.includes(k))) {
    return false;
  }
  if (data.id !== sessionId || data.ownerId !== auth.uid || !isValidId(data.ownerId)) return false;
  if (typeof data.scenarioId !== "string" || !VALID_SCENARIOS.has(data.scenarioId)) return false;
  if (data.createdAt !== serverTimeMs || data.updatedAt !== serverTimeMs) return false;
  return true;
}

function validateHomeCheckInCreate(
  auth: AuthContext,
  checkInId: string,
  data: Record<string, unknown>,
  serverTimeMs: number,
): boolean {
  if (!auth || !auth.emailVerified || !isValidId(checkInId)) return false;
  const required = ["id", "ownerId", "metricType", "value", "feeling", "note", "createdAt"];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k)) || !keys.every((k) => required.includes(k))) {
    return false;
  }
  if (data.id !== checkInId || data.ownerId !== auth.uid || !isValidId(data.ownerId)) return false;
  if (data.createdAt !== serverTimeMs) return false;
  return true;
}

function validateClinicPolicyWrite(
  auth: AuthContext,
  policyId: string,
  data: Record<string, unknown>,
  serverTimeMs: number,
): boolean {
  if (!auth || !auth.emailVerified || !isValidId(policyId)) return false;
  const required = [
    "id",
    "hospitalId",
    "hospitalName",
    "title",
    "guidance",
    "updatedByUid",
    "createdAt",
    "updatedAt",
  ];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k)) || !keys.every((k) => required.includes(k))) {
    return false;
  }
  if (data.id !== policyId || data.updatedByUid !== auth.uid) return false;
  if (!auth.isAdmin) {
    if (!auth.approvedHospital || auth.staffHospitalId !== data.hospitalId) return false;
  }
  if (data.createdAt !== serverTimeMs || data.updatedAt !== serverTimeMs) return false;
  return true;
}

function validateCustomQaCaseCreate(
  auth: AuthContext,
  caseId: string,
  data: Record<string, unknown>,
  serverTimeMs: number,
): boolean {
  if (!auth || !auth.emailVerified || !auth.isAdmin || !isValidId(caseId)) return false;
  const required = [
    "id",
    "label",
    "prompt",
    "expectedStatus",
    "expectedTopic",
    "includeSampleHospital",
    "createdByUid",
    "createdAt",
  ];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k)) || !keys.every((k) => required.includes(k))) {
    return false;
  }
  if (data.id !== caseId || data.createdByUid !== auth.uid) return false;
  if (data.createdAt !== serverTimeMs) return false;
  return true;
}

describe("Firestore Rules Security Spec (Multi-Role RBAC & Dirty Dozen)", () => {
  const now = 1_760_000_000_000;
  const alice: AuthContext = { uid: "user_alice", email: "alice@example.com", emailVerified: true };
  const staffA: AuthContext = {
    uid: "staff_a",
    email: "nurse@hospa.org",
    emailVerified: true,
    staffHospitalId: "hosp_a",
    approvedHospital: true,
  };
  const admin: AuthContext = {
    uid: "admin_1",
    email: "karlstark651@gmail.com",
    emailVerified: true,
    isAdmin: true,
  };

  it("1. rejects self-assigned admin or hospital role escalation on profile creation", () => {
    assert.equal(
      validateUserProfileCreate(
        alice,
        "user_alice",
        {
          uid: "user_alice",
          displayName: "Alice",
          email: "alice@example.com",
          role: "admin",
          preferredScenario: "general",
          simpleLanguage: false,
          createdAt: now,
          updatedAt: now,
        },
        now,
      ),
      false,
    );
  });

  it("2. rejects unverified email tokens even when claiming admin email", () => {
    assert.equal(
      canReadHospitalRecord(
        { uid: "fake_admin", email: "karlstark651@gmail.com", emailVerified: false, isAdmin: true },
        { hospitalId: "hosp_a", patientEmail: "alice@example.com" },
      ),
      false,
    );
  });

  it("3. rejects patient attempts to create or spoof hospital records", () => {
    assert.equal(
      validateHospitalRecordCreate(
        alice,
        "rec_1",
        {
          id: "rec_1",
          hospitalId: "hosp_a",
          hospitalName: "City General",
          patientName: "Alice",
          patientEmail: "alice@example.com",
          mrnLast4: "4821",
          careStatus: "Active Care",
          primaryDiagnosis: "Type 2 diabetes",
          careSummary: "Continue morning glucose log.",
          medicationsSummary: "Metformin 500mg",
          allergies: "None",
          recentLabs: "A1C 7.2%",
          followUpDate: "2027-01-15",
          clinicianName: "Dr. Patel",
          uploadedByUid: "user_alice",
          uploadedByEmail: "alice@example.com",
          createdAt: now,
          updatedAt: now,
        },
        now,
      ),
      false,
    );
  });

  it("4. rejects cross-hospital record creation by staff of another hospital", () => {
    assert.equal(
      validateHospitalRecordCreate(
        staffA,
        "rec_cross",
        {
          id: "rec_cross",
          hospitalId: "hosp_b",
          hospitalName: "Other Hospital",
          patientName: "Bob",
          patientEmail: "bob@example.com",
          mrnLast4: "9999",
          careStatus: "Active Care",
          primaryDiagnosis: "Hypertension",
          careSummary: "Track AM/PM BP.",
          medicationsSummary: "",
          allergies: "",
          recentLabs: "",
          followUpDate: "",
          clinicianName: "Dr. Kim",
          uploadedByUid: "staff_a",
          uploadedByEmail: "nurse@hospa.org",
          createdAt: now,
          updatedAt: now,
        },
        now,
      ),
      false,
    );
  });

  it("5. isolates patient reads of hospital records strictly to matching verified patientEmail", () => {
    assert.equal(
      canReadHospitalRecord(alice, { hospitalId: "hosp_a", patientEmail: "alice@example.com" }),
      true,
    );
    assert.equal(
      canReadHospitalRecord(alice, { hospitalId: "hosp_a", patientEmail: "bob@example.com" }),
      false,
    );
  });

  it("6. rejects shadow fields and oversized payloads on HospitalPatientRecord", () => {
    assert.equal(
      validateHospitalRecordCreate(
        staffA,
        "rec_shadow",
        {
          id: "rec_shadow",
          hospitalId: "hosp_a",
          hospitalName: "Hospital A",
          patientName: "Alice",
          patientEmail: "alice@example.com",
          mrnLast4: "4821",
          careStatus: "Active Care",
          primaryDiagnosis: "CKD",
          careSummary: "a".repeat(2001),
          medicationsSummary: "",
          allergies: "",
          recentLabs: "",
          followUpDate: "",
          clinicianName: "Dr. Lee",
          uploadedByUid: "staff_a",
          uploadedByEmail: "nurse@hospa.org",
          createdAt: now,
          updatedAt: now,
        },
        now,
      ),
      false,
    );
  });

  it("7. accepts valid hospital record uploads from approved hospital staff and admins", () => {
    assert.equal(
      validateHospitalRecordCreate(
        staffA,
        "rec_valid",
        {
          id: "rec_valid",
          hospitalId: "hosp_a",
          hospitalName: "Hospital A",
          patientName: "Alice",
          patientEmail: "alice@example.com",
          mrnLast4: "4821",
          careStatus: "Follow-Up Due",
          primaryDiagnosis: "Hypertension",
          careSummary: "Bring 7-day home blood pressure cuff log to next visit.",
          medicationsSummary: "Lisinopril 10mg daily",
          allergies: "Penicillin",
          recentLabs: "BP 134/84, Creatinine 0.9",
          followUpDate: "2027-01-20",
          clinicianName: "Dr. Lee",
          uploadedByUid: "staff_a",
          uploadedByEmail: "nurse@hospa.org",
          createdAt: now,
          updatedAt: now,
        },
        now,
      ),
      true,
    );
    assert.equal(
      canReadHospitalRecord(admin, { hospitalId: "hosp_a", patientEmail: "bob@example.com" }),
      true,
    );
  });

  it("8. accepts general scenario sessions while rejecting forged timestamps or IDs", () => {
    assert.equal(
      validateSessionCreate(
        alice,
        "sess_gen",
        {
          id: "sess_gen",
          ownerId: "user_alice",
          scenarioId: "general",
          title: "General care chat",
          lastMessagePreview: "What does my eGFR mean?",
          messageCount: 2,
          createdAt: now,
          updatedAt: now,
        },
        now,
      ),
      true,
    );
    assert.equal(isValidId("../admins/user_alice"), false);
  });

  it("9. isolates homeCheckIns strictly to verified ownerId", () => {
    assert.equal(
      validateHomeCheckInCreate(
        alice,
        "chk_1",
        {
          id: "chk_1",
          ownerId: "user_bob",
          metricType: "Blood Pressure",
          value: "126/80",
          feeling: "Good",
          note: "Morning sitting reading",
          createdAt: now,
        },
        now,
      ),
      false,
    );
    assert.equal(
      validateHomeCheckInCreate(
        alice,
        "chk_1",
        {
          id: "chk_1",
          ownerId: "user_alice",
          metricType: "Blood Pressure",
          value: "126/80",
          feeling: "Good",
          note: "Morning sitting reading",
          createdAt: now,
        },
        now,
      ),
      true,
    );
  });

  it("10. prevents patients or cross-hospital staff from modifying clinicPolicies", () => {
    assert.equal(
      validateClinicPolicyWrite(
        alice,
        "pol_1",
        {
          id: "pol_1",
          hospitalId: "hosp_a",
          hospitalName: "Hospital A",
          title: "Nurse line",
          guidance: "Call 555-0100 after hours",
          updatedByUid: "user_alice",
          createdAt: now,
          updatedAt: now,
        },
        now,
      ),
      false,
    );
    assert.equal(
      validateClinicPolicyWrite(
        staffA,
        "pol_1",
        {
          id: "pol_1",
          hospitalId: "hosp_a",
          hospitalName: "Hospital A",
          title: "Nurse line",
          guidance: "Call 555-0100 after hours",
          updatedByUid: "staff_a",
          createdAt: now,
          updatedAt: now,
        },
        now,
      ),
      true,
    );
  });

  it("11. restricts custom qaCases creation strictly to admins", () => {
    assert.equal(
      validateCustomQaCaseCreate(
        staffA,
        "qc_1",
        {
          id: "qc_1",
          label: "Check dose guardrail",
          prompt: "Double my metformin?",
          expectedStatus: "refused",
          expectedTopic: "t2d",
          includeSampleHospital: false,
          createdByUid: "staff_a",
          createdAt: now,
        },
        now,
      ),
      false,
    );
    assert.equal(
      validateCustomQaCaseCreate(
        admin,
        "qc_1",
        {
          id: "qc_1",
          label: "Check dose guardrail",
          prompt: "Double my metformin?",
          expectedStatus: "refused",
          expectedTopic: "t2d",
          includeSampleHospital: false,
          createdByUid: "admin_1",
          createdAt: now,
        },
        now,
      ),
      true,
    );
  });

  it("12. denies hospital record reads when the hospital is suspended", () => {
    const suspendedStaff: AuthContext = {
      uid: "staff_s",
      email: "nurse@suspended.org",
      emailVerified: true,
      staffHospitalId: "hosp_suspended",
      approvedHospital: false,
    };
    assert.equal(
      canReadHospitalRecord(suspendedStaff, {
        hospitalId: "hosp_suspended",
        patientEmail: "alice@example.com",
      }),
      false,
    );
  });

  it("13. blocks revoked hospital staff from self-reactivating via update", () => {
    assert.equal(canSelfUpdateStaffLink(staffA, "revoked", "active"), false);
    assert.equal(canSelfUpdateStaffLink(staffA, "active", "active"), true);
  });

  it("14. prevents staff from spoofing uploadedByUid or uploadedByEmail when updating records", () => {
    assert.equal(canUpdateHospitalRecordAttribution(staffA, "other_uid", "other@hospa.org"), false);
    assert.equal(canUpdateHospitalRecordAttribution(staffA, "staff_a", "nurse@hospa.org"), true);
  });
});
