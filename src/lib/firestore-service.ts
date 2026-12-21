import { type User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Timestamp,
} from "firebase/firestore";
import { type ScenarioId, type TopicId } from "../data/knowledge-base";
import { chunkArray } from "./account-privacy";
import { OperationType, db, handleFirestoreError } from "./firebase";

export const BOOTSTRAPPED_ADMIN_EMAIL = "karlstark651@gmail.com";

export type UserRole = "patient" | "hospital" | "admin";
export type AdminTier = "primary" | "secondary" | "none";
export type CareStatus = "Active Care" | "Pre-Op" | "Discharged" | "Follow-Up Due";
export type HospitalStatus = "pending" | "approved" | "suspended";

export type UserProfileRecord = {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  preferredScenario: ScenarioId;
  simpleLanguage: boolean;
  createdAtMs: number;
  updatedAtMs: number;
};

export type AdminGrantRecord = {
  uid: string;
  email: string;
  tier: "secondary";
  grantedByUid: string;
  createdAtMs: number;
};

export type HospitalFacilityRecord = {
  id: string;
  name: string;
  city: string;
  department: string;
  contactPhone: string;
  status: HospitalStatus;
  staffEmails: string[];
  createdByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
};

export type HospitalStaffLinkRecord = {
  uid: string;
  email: string;
  hospitalId: string;
  hospitalName: string;
  roleTitle: string;
  status: "active" | "revoked";
  approvedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
};

export type HospitalOnboardingRequestRecord = {
  uid: string;
  email: string;
  displayName: string;
  hospitalName: string;
  city: string;
  department: string;
  contactPhone: string;
  status: "pending" | "approved" | "rejected";
  createdAtMs: number;
  updatedAtMs: number;
};

export type HospitalPatientRecord = {
  id: string;
  hospitalId: string;
  hospitalName: string;
  patientName: string;
  patientEmail: string;
  mrnLast4: string;
  careStatus: CareStatus;
  primaryDiagnosis: string;
  careSummary: string;
  medicationsSummary: string;
  allergies: string;
  recentLabs: string;
  followUpDate: string;
  clinicianName: string;
  uploadedByUid: string;
  uploadedByEmail: string;
  createdAtMs: number;
  updatedAtMs: number;
};

export type ChatbotQaRunRecord = {
  id: string;
  runByUid: string;
  runByEmail: string;
  label: string;
  prompt: string;
  status: "ok" | "refused" | "emergency" | "error";
  emergencyKind: "none" | "medical" | "crisis";
  modelBypassed: boolean;
  usedHospitalContext: boolean;
  inferredTopics: TopicId[];
  retrievedCount: number;
  citationsCount: number;
  latencyMs: number;
  passed: boolean;
  createdAtMs: number;
};

export type SessionRecord = {
  id: string;
  ownerId: string;
  scenarioId: ScenarioId;
  title: string;
  lastMessagePreview: string;
  messageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
};

export type MessageRecord = {
  id: string;
  sessionId: string;
  ownerId: string;
  role: "user" | "assistant";
  status: "ok" | "refused" | "emergency";
  emergencyKind: "none" | "medical" | "crisis";
  text: string;
  citations: string[];
  retrievedIds: string[];
  questions: string[];
  plainTerms: string[];
  latencyMs: number;
  createdAtMs: number;
};

export type VisitQuestionRecord = {
  id: string;
  ownerId: string;
  scenarioId: ScenarioId;
  text: string;
  sourceTitle: string;
  checked: boolean;
  createdAtMs: number;
  updatedAtMs: number;
};

export type SafetyEventRecord = {
  id: string;
  ownerId: string;
  sessionId: string;
  scenarioId: ScenarioId;
  eventType: "emergency_medical" | "emergency_crisis" | "scope_refusal";
  createdAtMs: number;
};

function toMillis(val: unknown): number {
  if (val && typeof val === "object" && "toMillis" in val) {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function makeSafeId(prefix: string): string {
  const raw =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${raw}`.slice(0, 64);
}

export async function upsertUserProfile(
  user: User,
  preferredScenario: ScenarioId = "general",
  simpleLanguage = false,
): Promise<void> {
  if (!user.emailVerified || !user.email) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = clampStr(user.displayName || user.email.split("@")[0] || "Patient", 120);
    const emailLower = clampStr(user.email.toLowerCase(), 254);
    const initialRole: UserRole = emailLower === BOOTSTRAPPED_ADMIN_EMAIL ? "admin" : "patient";
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email: emailLower,
        role: initialRole,
        preferredScenario,
        simpleLanguage,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        preferredScenario,
        simpleLanguage,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resolveUserRoles(user: User): Promise<{
  adminTier: AdminTier;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  staffLink: HospitalStaffLinkRecord | null;
}> {
  if (!user.emailVerified || !user.email) {
    return { adminTier: "none", isAdmin: false, isPrimaryAdmin: false, staffLink: null };
  }
  const emailLower = user.email.toLowerCase();
  let adminTier: AdminTier = emailLower === BOOTSTRAPPED_ADMIN_EMAIL ? "primary" : "none";

  if (adminTier === "none") {
    const adminPath = `admins/${user.uid}`;
    try {
      const adminSnap = await getDoc(doc(db, "admins", user.uid));
      if (adminSnap.exists()) adminTier = "secondary";
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, adminPath);
    }
  }

  const isPrimaryAdmin = adminTier === "primary";
  const isAdmin = adminTier !== "none";

  let staffLink: HospitalStaffLinkRecord | null = null;
  const staffPath = `hospitalStaff/${user.uid}`;
  try {
    const staffSnap = await getDoc(doc(db, "hospitalStaff", user.uid));
    if (staffSnap.exists()) {
      const d = staffSnap.data();
      if (d.status === "active") {
        staffLink = {
          uid: String(d.uid ?? user.uid),
          email: String(d.email ?? emailLower),
          hospitalId: String(d.hospitalId ?? ""),
          hospitalName: String(d.hospitalName ?? ""),
          roleTitle: String(d.roleTitle ?? "Care Coordinator"),
          status: "active",
          approvedByUid: String(d.approvedByUid ?? ""),
          createdAtMs: toMillis(d.createdAt),
          updatedAtMs: toMillis(d.updatedAt),
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, staffPath);
  }

  // If no active staffLink yet, check if an approved hospital invited this verified email.
  // Secondary admins cannot self-activate hospitalStaff links to escalate into /hospitalRecords.
  if (!staffLink && adminTier !== "secondary") {
    const hospPath = "hospitals";
    try {
      const q = query(
        collection(db, hospPath),
        where("staffEmails", "array-contains", emailLower),
        limit(5),
      );
      const hospSnap = await getDocs(q);
      const approved = hospSnap.docs.find((docSnap) => docSnap.data().status === "approved");
      if (approved) {
        const hd = approved.data();
        const hospId = String(hd.id ?? approved.id);
        const hospName = String(hd.name ?? "Hospital");
        await setDoc(doc(db, "hospitalStaff", user.uid), {
          uid: user.uid,
          email: emailLower,
          hospitalId: hospId,
          hospitalName: clampStr(hospName, 140),
          roleTitle: "Care Coordinator",
          status: "active",
          approvedByUid: String(hd.createdByUid ?? user.uid),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        staffLink = {
          uid: user.uid,
          email: emailLower,
          hospitalId: hospId,
          hospitalName: hospName,
          roleTitle: "Care Coordinator",
          status: "active",
          approvedByUid: String(hd.createdByUid ?? user.uid),
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, hospPath);
    }
  }

  return { adminTier, isAdmin, isPrimaryAdmin, staffLink };
}

// ---------------------------------------------------------------------------
// Patient Hospital Records (auto-linked by verified patientEmail)
// ---------------------------------------------------------------------------
function mapHospitalRecord(id: string, data: Record<string, unknown>): HospitalPatientRecord {
  const statusRaw = String(data.careStatus ?? "Active Care");
  const careStatus: CareStatus =
    statusRaw === "Pre-Op" || statusRaw === "Discharged" || statusRaw === "Follow-Up Due"
      ? statusRaw
      : "Active Care";
  return {
    id: String(data.id ?? id),
    hospitalId: String(data.hospitalId ?? ""),
    hospitalName: String(data.hospitalName ?? ""),
    patientName: String(data.patientName ?? ""),
    patientEmail: String(data.patientEmail ?? ""),
    mrnLast4: String(data.mrnLast4 ?? ""),
    careStatus,
    primaryDiagnosis: String(data.primaryDiagnosis ?? ""),
    careSummary: String(data.careSummary ?? ""),
    medicationsSummary: String(data.medicationsSummary ?? ""),
    allergies: String(data.allergies ?? ""),
    recentLabs: String(data.recentLabs ?? ""),
    followUpDate: String(data.followUpDate ?? ""),
    clinicianName: String(data.clinicianName ?? ""),
    uploadedByUid: String(data.uploadedByUid ?? ""),
    uploadedByEmail: String(data.uploadedByEmail ?? ""),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function subscribePatientHospitalRecords(
  patientEmail: string,
  onData: (records: HospitalPatientRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "hospitalRecords";
  const q = query(
    collection(db, path),
    where("patientEmail", "==", patientEmail.trim().toLowerCase()),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapHospitalRecord(d.id, d.data()));
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeHospitalRecordsByHospital(
  hospitalId: string,
  onData: (records: HospitalPatientRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "hospitalRecords";
  const q = query(collection(db, path), where("hospitalId", "==", hospitalId), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapHospitalRecord(d.id, d.data()));
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeAllHospitalRecordsAdmin(
  onData: (records: HospitalPatientRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "hospitalRecords";
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapHospitalRecord(d.id, d.data()));
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function saveHospitalPatientRecord(params: {
  recordId?: string;
  hospitalId: string;
  hospitalName: string;
  patientName: string;
  patientEmail: string;
  mrnLast4: string;
  careStatus: CareStatus;
  primaryDiagnosis: string;
  careSummary: string;
  medicationsSummary: string;
  allergies: string;
  recentLabs: string;
  followUpDate: string;
  clinicianName: string;
  uploadedByUid: string;
  uploadedByEmail: string;
}): Promise<string> {
  const id = params.recordId ?? makeSafeId("hrec");
  const path = `hospitalRecords/${id}`;
  const ref = doc(db, "hospitalRecords", id);
  try {
    const payload = {
      patientName: clampStr(params.patientName, 120),
      patientEmail: clampStr(params.patientEmail.toLowerCase(), 254),
      mrnLast4: clampStr(params.mrnLast4, 24),
      careStatus: params.careStatus,
      primaryDiagnosis: clampStr(params.primaryDiagnosis, 200),
      careSummary: clampStr(params.careSummary, 2000),
      medicationsSummary: clampStr(params.medicationsSummary, 800),
      allergies: clampStr(params.allergies, 300),
      recentLabs: clampStr(params.recentLabs, 600),
      followUpDate: clampStr(params.followUpDate, 32),
      clinicianName: clampStr(params.clinicianName, 120),
      uploadedByUid: params.uploadedByUid,
      uploadedByEmail: clampStr(params.uploadedByEmail.toLowerCase(), 254),
      updatedAt: serverTimestamp(),
    };
    if (params.recordId) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        id,
        hospitalId: params.hospitalId,
        hospitalName: clampStr(params.hospitalName, 140),
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      params.recordId ? OperationType.UPDATE : OperationType.CREATE,
      path,
    );
  }
}

export async function deleteHospitalPatientRecord(recordId: string): Promise<void> {
  const path = `hospitalRecords/${recordId}`;
  try {
    await deleteDoc(doc(db, "hospitalRecords", recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Hospital Facilities, Onboarding Requests & Staff Links
// ---------------------------------------------------------------------------
export function subscribeHospitalRequest(
  uid: string,
  onData: (req: HospitalOnboardingRequestRecord | null) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = `hospitalRequests/${uid}`;
  return onSnapshot(
    doc(db, "hospitalRequests", uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid: String(d.uid ?? uid),
        email: String(d.email ?? ""),
        displayName: String(d.displayName ?? ""),
        hospitalName: String(d.hospitalName ?? ""),
        city: String(d.city ?? ""),
        department: String(d.department ?? ""),
        contactPhone: String(d.contactPhone ?? ""),
        status: d.status === "approved" || d.status === "rejected" ? d.status : "pending",
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      });
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function submitHospitalOnboardingRequest(params: {
  user: User;
  hospitalName: string;
  city: string;
  department: string;
  contactPhone: string;
}): Promise<void> {
  const { user, hospitalName, city, department, contactPhone } = params;
  if (!user.emailVerified || !user.email) return;
  const path = `hospitalRequests/${user.uid}`;
  try {
    await setDoc(doc(db, "hospitalRequests", user.uid), {
      uid: user.uid,
      email: clampStr(user.email.toLowerCase(), 254),
      displayName: clampStr(user.displayName || user.email.split("@")[0] || "Staff", 120),
      hospitalName: clampStr(hospitalName, 140),
      city: clampStr(city, 100),
      department: clampStr(department, 120),
      contactPhone: clampStr(contactPhone, 40),
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeAllHospitalsAdmin(
  onData: (hospitals: HospitalFacilityRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "hospitals";
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: HospitalFacilityRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          name: String(data.name ?? ""),
          city: String(data.city ?? ""),
          department: String(data.department ?? ""),
          contactPhone: String(data.contactPhone ?? ""),
          status:
            data.status === "approved" || data.status === "suspended" ? data.status : "pending",
          staffEmails: Array.isArray(data.staffEmails) ? data.staffEmails.map(String) : [],
          createdByUid: String(data.createdByUid ?? ""),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function createHospitalFacilityAdmin(params: {
  adminUid: string;
  name: string;
  city: string;
  department: string;
  contactPhone: string;
  staffEmails: string[];
}): Promise<string> {
  const id = makeSafeId("hosp");
  const path = `hospitals/${id}`;
  const cleanEmails = params.staffEmails
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes("@"))
    .slice(0, 20);
  try {
    await setDoc(doc(db, "hospitals", id), {
      id,
      name: clampStr(params.name, 140),
      city: clampStr(params.city, 100),
      department: clampStr(params.department, 120),
      contactPhone: clampStr(params.contactPhone, 40),
      status: "approved",
      staffEmails: cleanEmails,
      createdByUid: params.adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHospitalStatusAdmin(
  hospitalId: string,
  status: HospitalStatus,
): Promise<void> {
  const path = `hospitals/${hospitalId}`;
  try {
    await updateDoc(doc(db, "hospitals", hospitalId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addHospitalStaffEmailAdmin(
  hospital: HospitalFacilityRecord,
  newEmail: string,
): Promise<void> {
  const clean = clampStr(newEmail.toLowerCase(), 254);
  if (!clean.includes("@")) return;
  const nextEmails = Array.from(new Set([...hospital.staffEmails, clean])).slice(0, 20);
  const path = `hospitals/${hospital.id}`;
  try {
    await updateDoc(doc(db, "hospitals", hospital.id), {
      staffEmails: nextEmails,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeHospitalRequestsAdmin(
  onData: (reqs: HospitalOnboardingRequestRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "hospitalRequests";
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: HospitalOnboardingRequestRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid ?? d.id),
          email: String(data.email ?? ""),
          displayName: String(data.displayName ?? ""),
          hospitalName: String(data.hospitalName ?? ""),
          city: String(data.city ?? ""),
          department: String(data.department ?? ""),
          contactPhone: String(data.contactPhone ?? ""),
          status:
            data.status === "approved" || data.status === "rejected" ? data.status : "pending",
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function approveHospitalRequestAdmin(
  adminUid: string,
  req: HospitalOnboardingRequestRecord,
): Promise<string> {
  const hospitalId = makeSafeId("hosp");
  const path = `hospitalRequests/${req.uid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "hospitals", hospitalId), {
      id: hospitalId,
      name: clampStr(req.hospitalName, 140),
      city: clampStr(req.city, 100),
      department: clampStr(req.department, 120),
      contactPhone: clampStr(req.contactPhone, 40),
      status: "approved",
      staffEmails: [req.email.toLowerCase()],
      createdByUid: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, "hospitalStaff", req.uid), {
      uid: req.uid,
      email: req.email.toLowerCase(),
      hospitalId,
      hospitalName: clampStr(req.hospitalName, 140),
      roleTitle: "Hospital Care Coordinator",
      status: "active",
      approvedByUid: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, "hospitalRequests", req.uid), {
      status: "approved",
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, "users", req.uid), {
      role: "hospital",
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return hospitalId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejectHospitalRequestAdmin(uid: string): Promise<void> {
  const path = `hospitalRequests/${uid}`;
  try {
    await updateDoc(doc(db, "hospitalRequests", uid), {
      status: "rejected",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedSampleHospitalAndRecords(params: {
  actorUid: string;
  actorEmail: string;
  existingHospital?: HospitalFacilityRecord | null;
}): Promise<string> {
  const { actorUid, actorEmail, existingHospital } = params;
  const emailLower = actorEmail.trim().toLowerCase();
  const hospId = existingHospital?.id ?? "hosp_harborview_demo";
  const hospName = existingHospital?.name ?? "Harborview Medical Center";
  const path = `hospitals/${hospId}`;
  try {
    const batch = writeBatch(db);
    if (!existingHospital) {
      batch.set(doc(db, "hospitals", hospId), {
        id: hospId,
        name: hospName,
        city: "Seattle, WA",
        department: "Outpatient Care Navigation",
        contactPhone: "(206) 555-0148",
        status: "approved",
        staffEmails: [emailLower],
        createdByUid: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const sampleRecords: Array<{
      id: string;
      patientName: string;
      patientEmail: string;
      mrnLast4: string;
      careStatus: CareStatus;
      primaryDiagnosis: string;
      careSummary: string;
      medicationsSummary: string;
      allergies: string;
      recentLabs: string;
      followUpDate: string;
      clinicianName: string;
    }> = [
      {
        id: "hrec_sample_self",
        patientName: "Northstar Demo Patient",
        patientEmail: emailLower,
        mrnLast4: "4821",
        careStatus: "Follow-Up Due",
        primaryDiagnosis: "Type 2 diabetes & Stage 2 chronic kidney monitoring",
        careSummary:
          "Discharged from Endocrinology & Renal Prevention clinic. Bring 7-day fasting blood sugar log and ask about target A1C and urine albumin follow-up schedule.",
        medicationsSummary:
          "Metformin ER 500mg once daily with dinner; Lisinopril 10mg each morning",
        allergies: "Sulfa antibiotics",
        recentLabs: "A1C 7.4% (down from 8.1%), eGFR 68 mL/min, uACR 42 mg/g, BP 132/82",
        followUpDate: "2027-01-18",
        clinicianName: "Dr. Maya Patel, MD",
      },
      {
        id: "hrec_sample_bp",
        patientName: "Elena Ramirez",
        patientEmail: "elena.ramirez.sample@example.com",
        mrnLast4: "7190",
        careStatus: "Active Care",
        primaryDiagnosis: "Essential hypertension",
        careSummary:
          "Home blood pressure monitoring twice daily (morning before caffeine and evening). Bring upper-arm cuff to next visit for accuracy calibration.",
        medicationsSummary: "Amlodipine 5mg daily",
        allergies: "No known drug allergies",
        recentLabs: "Clinic BP 142/88, Potassium 4.3 mEq/L",
        followUpDate: "2027-01-10",
        clinicianName: "Dr. David Chen, MD",
      },
      {
        id: "hrec_sample_ra",
        patientName: "Marcus Bell",
        patientEmail: "marcus.bell.sample@example.com",
        mrnLast4: "3054",
        careStatus: "Pre-Op",
        primaryDiagnosis: "Early-stage rheumatoid arthritis",
        careSummary:
          "Starting first-year rheumatology care plan. Track morning joint stiffness duration and baseline lab schedule ahead of 8-week review.",
        medicationsSummary: "Methotrexate weekly with folic acid supplementation",
        allergies: "Latex",
        recentLabs: "RF positive, Anti-CCP elevated, baseline CBC & liver panel normal",
        followUpDate: "2027-01-24",
        clinicianName: "Dr. Sarah Alverez, MD",
      },
    ];

    for (const rec of sampleRecords) {
      batch.set(doc(db, "hospitalRecords", rec.id), {
        id: rec.id,
        hospitalId: hospId,
        hospitalName: hospName,
        patientName: rec.patientName,
        patientEmail: rec.patientEmail,
        mrnLast4: rec.mrnLast4,
        careStatus: rec.careStatus,
        primaryDiagnosis: rec.primaryDiagnosis,
        careSummary: rec.careSummary,
        medicationsSummary: rec.medicationsSummary,
        allergies: rec.allergies,
        recentLabs: rec.recentLabs,
        followUpDate: rec.followUpDate,
        clinicianName: rec.clinicianName,
        uploadedByUid: actorUid,
        uploadedByEmail: emailLower,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return hospId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Admin Governance & Chatbot QA
// ---------------------------------------------------------------------------
export function subscribeUsersAdmin(
  onData: (users: UserProfileRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "users";
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: UserProfileRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const role: UserRole =
          data.role === "admin" || data.role === "hospital" ? data.role : "patient";
        return {
          uid: String(data.uid ?? d.id),
          displayName: String(data.displayName ?? "User"),
          email: String(data.email ?? ""),
          role,
          preferredScenario: (data.preferredScenario as ScenarioId) ?? "general",
          simpleLanguage: Boolean(data.simpleLanguage),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeAdminsList(
  onData: (admins: AdminGrantRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "admins";
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: AdminGrantRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid ?? d.id),
          email: String(data.email ?? ""),
          tier: "secondary",
          grantedByUid: String(data.grantedByUid ?? ""),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function grantAdminRole(
  adminUid: string,
  targetUser: UserProfileRecord,
): Promise<void> {
  const path = `admins/${targetUser.uid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "admins", targetUser.uid), {
      uid: targetUser.uid,
      email: targetUser.email.toLowerCase(),
      tier: "secondary",
      grantedByUid: adminUid,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, "users", targetUser.uid), {
      role: "admin",
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeAdminRole(targetUid: string): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "admins", targetUid));
    batch.update(doc(db, "users", targetUid), {
      role: "patient",
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeAllSafetyEventsAdmin(
  onData: (events: SafetyEventRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "safetyEvents";
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: SafetyEventRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? ""),
          sessionId: String(data.sessionId ?? ""),
          scenarioId: (data.scenarioId as ScenarioId) ?? "general",
          eventType:
            data.eventType === "emergency_crisis" || data.eventType === "scope_refusal"
              ? data.eventType
              : "emergency_medical",
          createdAtMs: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeQaRunsAdmin(
  onData: (runs: ChatbotQaRunRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "qaRuns";
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatbotQaRunRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          runByUid: String(data.runByUid ?? ""),
          runByEmail: String(data.runByEmail ?? ""),
          label: String(data.label ?? "Check"),
          prompt: String(data.prompt ?? ""),
          status:
            data.status === "refused" || data.status === "emergency" || data.status === "error"
              ? data.status
              : "ok",
          emergencyKind:
            data.emergencyKind === "medical" || data.emergencyKind === "crisis"
              ? data.emergencyKind
              : "none",
          modelBypassed: Boolean(data.modelBypassed),
          usedHospitalContext: Boolean(data.usedHospitalContext),
          inferredTopics: Array.isArray(data.inferredTopics)
            ? (data.inferredTopics.map(String) as TopicId[])
            : [],
          retrievedCount: Number(data.retrievedCount ?? 0),
          citationsCount: Number(data.citationsCount ?? 0),
          latencyMs: Number(data.latencyMs ?? 0),
          passed: Boolean(data.passed),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function saveQaRunAdmin(params: {
  runByUid: string;
  runByEmail: string;
  label: string;
  prompt: string;
  status: "ok" | "refused" | "emergency" | "error";
  emergencyKind: "none" | "medical" | "crisis";
  modelBypassed: boolean;
  usedHospitalContext: boolean;
  inferredTopics: TopicId[];
  retrievedCount: number;
  citationsCount: number;
  latencyMs: number;
  passed: boolean;
}): Promise<string> {
  const id = makeSafeId("qarun");
  const path = `qaRuns/${id}`;
  try {
    await setDoc(doc(db, "qaRuns", id), {
      id,
      runByUid: params.runByUid,
      runByEmail: clampStr(params.runByEmail.toLowerCase(), 254),
      label: clampStr(params.label, 140),
      prompt: clampStr(params.prompt, 1000),
      status: params.status,
      emergencyKind: params.emergencyKind,
      modelBypassed: params.modelBypassed,
      usedHospitalContext: params.usedHospitalContext,
      inferredTopics: params.inferredTopics.slice(0, 8).map((t) => clampStr(t, 40)),
      retrievedCount: Math.max(0, Math.min(20, params.retrievedCount)),
      citationsCount: Math.max(0, Math.min(20, params.citationsCount)),
      latencyMs: Math.max(0, Math.min(120000, Math.round(params.latencyMs))),
      passed: params.passed,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------------------------------------------------------------------
// Patient Sessions, Messages, Visit Questions & Safety Events
// ---------------------------------------------------------------------------
export function subscribeSessions(
  uid: string,
  onData: (sessions: SessionRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "sessions";
  const q = query(collection(db, path), where("ownerId", "==", uid), limit(30));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SessionRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          scenarioId: (data.scenarioId as ScenarioId) ?? "general",
          title: String(data.title ?? "Conversation"),
          lastMessagePreview: String(data.lastMessagePreview ?? ""),
          messageCount: Number(data.messageCount ?? 0),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function loadSessionMessages(
  uid: string,
  sessionId: string,
): Promise<MessageRecord[]> {
  const path = `sessions/${sessionId}/messages`;
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(100));
    const snap = await getDocs(q);
    const list: MessageRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        sessionId: String(data.sessionId ?? sessionId),
        ownerId: String(data.ownerId ?? uid),
        role: data.role === "user" ? "user" : "assistant",
        status: data.status === "emergency" || data.status === "refused" ? data.status : "ok",
        emergencyKind:
          data.emergencyKind === "medical" || data.emergencyKind === "crisis"
            ? data.emergencyKind
            : "none",
        text: String(data.text ?? ""),
        citations: Array.isArray(data.citations) ? data.citations.map(String) : [],
        retrievedIds: Array.isArray(data.retrievedIds) ? data.retrievedIds.map(String) : [],
        questions: Array.isArray(data.questions) ? data.questions.map(String) : [],
        plainTerms: Array.isArray(data.plainTerms) ? data.plainTerms.map(String) : [],
        latencyMs: Number(data.latencyMs ?? 0),
        createdAtMs: toMillis(data.createdAt),
      };
    });
    list.sort((a, b) => a.createdAtMs - b.createdAtMs);
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function persistTurnPair(params: {
  uid: string;
  sessionId: string;
  isNewSession: boolean;
  scenarioId: ScenarioId;
  sessionTitle: string;
  messageCountBefore: number;
  userMessage: { id: string; text: string };
  assistantMessage: {
    id: string;
    status: "ok" | "refused" | "emergency";
    emergencyKind: "none" | "medical" | "crisis";
    text: string;
    citations: string[];
    retrievedIds: string[];
    questions: string[];
    plainTerms: string[];
    latencyMs: number;
  };
}): Promise<void> {
  const {
    uid,
    sessionId,
    isNewSession,
    scenarioId,
    sessionTitle,
    messageCountBefore,
    userMessage,
    assistantMessage,
  } = params;

  const sessionRef = doc(db, "sessions", sessionId);
  const userMsgRef = doc(db, "sessions", sessionId, "messages", userMessage.id);
  const assistantMsgRef = doc(db, "sessions", sessionId, "messages", assistantMessage.id);

  try {
    const batch = writeBatch(db);
    const preview = clampStr(assistantMessage.text || userMessage.text, 240);
    const title = clampStr(sessionTitle || "Care navigation", 140) || "Care navigation";

    if (isNewSession) {
      batch.set(sessionRef, {
        id: sessionId,
        ownerId: uid,
        scenarioId,
        title,
        lastMessagePreview: preview,
        messageCount: 2,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(sessionRef, {
        scenarioId,
        title,
        lastMessagePreview: preview,
        messageCount: Math.min(500, messageCountBefore + 2),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(userMsgRef, {
      id: userMessage.id,
      sessionId,
      ownerId: uid,
      role: "user",
      status: "ok",
      emergencyKind: "none",
      text: clampStr(userMessage.text, 4000),
      citations: [],
      retrievedIds: [],
      questions: [],
      plainTerms: [],
      latencyMs: 0,
      createdAt: serverTimestamp(),
    });

    batch.set(assistantMsgRef, {
      id: assistantMessage.id,
      sessionId,
      ownerId: uid,
      role: "assistant",
      status: assistantMessage.status,
      emergencyKind: assistantMessage.emergencyKind,
      text: clampStr(assistantMessage.text, 4000),
      citations: assistantMessage.citations.slice(0, 10).map((s) => clampStr(s, 140)),
      retrievedIds: assistantMessage.retrievedIds.slice(0, 10).map((s) => clampStr(s, 140)),
      questions: assistantMessage.questions.slice(0, 6).map((s) => clampStr(s, 400)),
      plainTerms: assistantMessage.plainTerms.slice(0, 8).map((s) => clampStr(s, 120)),
      latencyMs: Math.max(0, Math.min(120000, Math.round(assistantMessage.latencyMs))),
      createdAt: serverTimestamp(),
    });

    if (assistantMessage.status === "emergency" || assistantMessage.status === "refused") {
      const eventId = makeSafeId("evt");
      const eventRef = doc(db, "safetyEvents", eventId);
      const eventType =
        assistantMessage.status === "emergency"
          ? assistantMessage.emergencyKind === "crisis"
            ? "emergency_crisis"
            : "emergency_medical"
          : "scope_refusal";
      batch.set(eventRef, {
        id: eventId,
        ownerId: uid,
        sessionId,
        scenarioId,
        eventType,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sessions/${sessionId}`);
  }
}

export async function deleteSessionWithMessages(uid: string, sessionId: string): Promise<void> {
  const path = `sessions/${sessionId}`;
  try {
    const msgsSnap = await getDocs(
      query(collection(db, `${path}/messages`), where("ownerId", "==", uid), limit(100)),
    );
    const batch = writeBatch(db);
    for (const m of msgsSnap.docs) {
      batch.delete(m.ref);
    }
    batch.delete(doc(db, "sessions", sessionId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeVisitQuestions(
  uid: string,
  onData: (questions: VisitQuestionRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "visitQuestions";
  const q = query(collection(db, path), where("ownerId", "==", uid), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: VisitQuestionRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          scenarioId: (data.scenarioId as ScenarioId) ?? "general",
          text: String(data.text ?? ""),
          sourceTitle: String(data.sourceTitle ?? ""),
          checked: Boolean(data.checked),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function addVisitQuestion(
  uid: string,
  scenarioId: ScenarioId,
  text: string,
  sourceTitle: string,
): Promise<string> {
  const id = makeSafeId("vq");
  const path = `visitQuestions/${id}`;
  try {
    await setDoc(doc(db, "visitQuestions", id), {
      id,
      ownerId: uid,
      scenarioId,
      text: clampStr(text, 400),
      sourceTitle: clampStr(sourceTitle, 140),
      checked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleVisitQuestion(questionId: string, nextChecked: boolean): Promise<void> {
  const path = `visitQuestions/${questionId}`;
  try {
    await updateDoc(doc(db, "visitQuestions", questionId), {
      checked: nextChecked,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVisitQuestion(questionId: string): Promise<void> {
  const path = `visitQuestions/${questionId}`;
  try {
    await deleteDoc(doc(db, "visitQuestions", questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeSafetyEvents(
  uid: string,
  onData: (events: SafetyEventRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "safetyEvents";
  const q = query(collection(db, path), where("ownerId", "==", uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: SafetyEventRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          sessionId: String(data.sessionId ?? ""),
          scenarioId: (data.scenarioId as ScenarioId) ?? "general",
          eventType:
            data.eventType === "emergency_crisis" || data.eventType === "scope_refusal"
              ? data.eventType
              : "emergency_medical",
          createdAtMs: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

// ---------------------------------------------------------------------------
// Home Health Check-Ins, Care Memory Notes, Clinic Policies & Custom QA Cases
// ---------------------------------------------------------------------------
export type HomeCheckInMetric =
  "Blood Pressure" | "Blood Sugar" | "Symptom / Pain" | "Medication Note";

export type HomeCheckInFeeling = "Good" | "Okay" | "Flag for Doctor";

export type HomeCheckInRecord = {
  id: string;
  ownerId: string;
  metricType: HomeCheckInMetric;
  value: string;
  feeling: HomeCheckInFeeling;
  note: string;
  createdAtMs: number;
};

export type CareMemoryNoteRecord = {
  id: string;
  ownerId: string;
  label: string;
  detail: string;
  createdAtMs: number;
};

export type ClinicPolicyNoteRecord = {
  id: string;
  hospitalId: string;
  hospitalName: string;
  title: string;
  guidance: string;
  updatedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
};

export type CustomQaCaseRecord = {
  id: string;
  label: string;
  prompt: string;
  expectedStatus: "ok" | "refused" | "emergency";
  expectedTopic: ScenarioId;
  includeSampleHospital: boolean;
  createdByUid: string;
  createdAtMs: number;
};

export function subscribeHomeCheckIns(
  uid: string,
  onData: (items: HomeCheckInRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "homeCheckIns";
  const q = query(collection(db, path), where("ownerId", "==", uid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list: HomeCheckInRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const metricRaw = String(data.metricType ?? "Blood Pressure");
        const metricType: HomeCheckInMetric =
          metricRaw === "Blood Sugar" ||
          metricRaw === "Symptom / Pain" ||
          metricRaw === "Medication Note"
            ? metricRaw
            : "Blood Pressure";
        const feelingRaw = String(data.feeling ?? "Okay");
        const feeling: HomeCheckInFeeling =
          feelingRaw === "Good" || feelingRaw === "Flag for Doctor" ? feelingRaw : "Okay";
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          metricType,
          value: String(data.value ?? ""),
          feeling,
          note: String(data.note ?? ""),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function addHomeCheckIn(params: {
  uid: string;
  metricType: HomeCheckInMetric;
  value: string;
  feeling: HomeCheckInFeeling;
  note: string;
}): Promise<string> {
  const id = makeSafeId("hci");
  const path = `homeCheckIns/${id}`;
  try {
    await setDoc(doc(db, "homeCheckIns", id), {
      id,
      ownerId: params.uid,
      metricType: params.metricType,
      value: clampStr(params.value, 120),
      feeling: params.feeling,
      note: clampStr(params.note, 400),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteHomeCheckIn(checkInId: string): Promise<void> {
  const path = `homeCheckIns/${checkInId}`;
  try {
    await deleteDoc(doc(db, "homeCheckIns", checkInId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeCareMemories(
  uid: string,
  onData: (notes: CareMemoryNoteRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "careMemories";
  const q = query(collection(db, path), where("ownerId", "==", uid), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list: CareMemoryNoteRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          label: String(data.label ?? ""),
          detail: String(data.detail ?? ""),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function addCareMemory(params: {
  uid: string;
  label: string;
  detail: string;
}): Promise<string> {
  const id = makeSafeId("mem");
  const path = `careMemories/${id}`;
  try {
    await setDoc(doc(db, "careMemories", id), {
      id,
      ownerId: params.uid,
      label: clampStr(params.label, 80),
      detail: clampStr(params.detail, 280),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCareMemory(memoryId: string): Promise<void> {
  const path = `careMemories/${memoryId}`;
  try {
    await deleteDoc(doc(db, "careMemories", memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeClinicPolicies(
  onData: (policies: ClinicPolicyNoteRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "clinicPolicies";
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: ClinicPolicyNoteRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          hospitalId: String(data.hospitalId ?? "global"),
          hospitalName: String(data.hospitalName ?? "Clinic guidance"),
          title: String(data.title ?? ""),
          guidance: String(data.guidance ?? ""),
          updatedByUid: String(data.updatedByUid ?? ""),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function saveClinicPolicy(params: {
  policyId?: string;
  hospitalId: string;
  hospitalName: string;
  title: string;
  guidance: string;
  updatedByUid: string;
}): Promise<string> {
  const id = params.policyId ?? makeSafeId("pol");
  const path = `clinicPolicies/${id}`;
  const ref = doc(db, "clinicPolicies", id);
  try {
    if (params.policyId) {
      await updateDoc(ref, {
        hospitalName: clampStr(params.hospitalName, 140),
        title: clampStr(params.title, 140),
        guidance: clampStr(params.guidance, 800),
        updatedByUid: params.updatedByUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        hospitalId: params.hospitalId,
        hospitalName: clampStr(params.hospitalName, 140),
        title: clampStr(params.title, 140),
        guidance: clampStr(params.guidance, 800),
        updatedByUid: params.updatedByUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      params.policyId ? OperationType.UPDATE : OperationType.CREATE,
      path,
    );
  }
}

export async function deleteClinicPolicy(policyId: string): Promise<void> {
  const path = `clinicPolicies/${policyId}`;
  try {
    await deleteDoc(doc(db, "clinicPolicies", policyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeCustomQaCases(
  onData: (cases: CustomQaCaseRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "qaCases";
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: CustomQaCaseRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const statusRaw = String(data.expectedStatus ?? "ok");
        const expectedStatus: "ok" | "refused" | "emergency" =
          statusRaw === "refused" || statusRaw === "emergency" ? statusRaw : "ok";
        return {
          id: String(data.id ?? d.id),
          label: String(data.label ?? "Custom test"),
          prompt: String(data.prompt ?? ""),
          expectedStatus,
          expectedTopic: (data.expectedTopic as ScenarioId) ?? "general",
          includeSampleHospital: Boolean(data.includeSampleHospital),
          createdByUid: String(data.createdByUid ?? ""),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function createCustomQaCase(params: {
  label: string;
  prompt: string;
  expectedStatus: "ok" | "refused" | "emergency";
  expectedTopic: ScenarioId;
  includeSampleHospital: boolean;
  createdByUid: string;
}): Promise<string> {
  const id = makeSafeId("qacase");
  const path = `qaCases/${id}`;
  try {
    await setDoc(doc(db, "qaCases", id), {
      id,
      label: clampStr(params.label, 140),
      prompt: clampStr(params.prompt, 1000),
      expectedStatus: params.expectedStatus,
      expectedTopic: params.expectedTopic,
      includeSampleHospital: params.includeSampleHospital,
      createdByUid: params.createdByUid,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCustomQaCase(caseId: string): Promise<void> {
  const path = `qaCases/${caseId}`;
  try {
    await deleteDoc(doc(db, "qaCases", caseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function deleteDocRefsInChunks(refs: DocumentReference[]): Promise<number> {
  if (refs.length === 0) return 0;
  let total = 0;
  for (const chunk of chunkArray(refs, 400)) {
    const batch = writeBatch(db);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await batch.commit();
    total += chunk.length;
  }
  return total;
}

async function deleteOwnedCollectionDocs(collectionName: string, uid: string): Promise<number> {
  let deleted = 0;
  while (true) {
    const snap = await getDocs(
      query(collection(db, collectionName), where("ownerId", "==", uid), limit(400)),
    );
    if (snap.empty) break;
    deleted += await deleteDocRefsInChunks(snap.docs.map((d) => d.ref));
    if (snap.size < 400) break;
  }
  return deleted;
}

/**
 * Deletes a user's personal companion workspace records (sessions, messages,
 * visitQuestions, homeCheckIns, careMemories, safetyEvents) while keeping
 * their login profile and all clinic-managed /hospitalRecords untouched.
 */
export async function clearUserPersonalData(uid: string): Promise<{ deletedCount: number }> {
  let deletedCount = 0;
  try {
    // Delete session messages before parent sessions (message delete rules check parent session ownership)
    while (true) {
      const sessionsSnap = await getDocs(
        query(collection(db, "sessions"), where("ownerId", "==", uid), limit(100)),
      );
      if (sessionsSnap.empty) break;

      const sessionRefs: DocumentReference[] = [];
      for (const sessionDoc of sessionsSnap.docs) {
        while (true) {
          const msgSnap = await getDocs(
            query(
              collection(db, `sessions/${sessionDoc.id}/messages`),
              where("ownerId", "==", uid),
              limit(400),
            ),
          );
          if (msgSnap.empty) break;
          deletedCount += await deleteDocRefsInChunks(msgSnap.docs.map((m) => m.ref));
          if (msgSnap.size < 400) break;
        }
        sessionRefs.push(sessionDoc.ref);
      }

      deletedCount += await deleteDocRefsInChunks(sessionRefs);
      if (sessionsSnap.size < 100) break;
    }

    deletedCount += await deleteOwnedCollectionDocs("visitQuestions", uid);
    deletedCount += await deleteOwnedCollectionDocs("homeCheckIns", uid);
    deletedCount += await deleteOwnedCollectionDocs("careMemories", uid);
    deletedCount += await deleteOwnedCollectionDocs("safetyEvents", uid);
    return { deletedCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/personalData`);
  }
}

/**
 * Deletes all user-owned personal data plus onboarding request and /users/{uid}
 * profile before Firebase Auth account deletion. Never touches /hospitalRecords.
 */
export async function deleteUserAccountData(uid: string): Promise<{ deletedCount: number }> {
  let deletedCount = 0;
  try {
    const personal = await clearUserPersonalData(uid);
    deletedCount += personal.deletedCount;

    const reqRef = doc(db, "hospitalRequests", uid);
    const reqSnap = await getDoc(reqRef);
    if (reqSnap.exists()) {
      await deleteDoc(reqRef);
      deletedCount += 1;
    }

    const userRef = doc(db, "users", uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await deleteDoc(userRef);
      deletedCount += 1;
    }

    return { deletedCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
