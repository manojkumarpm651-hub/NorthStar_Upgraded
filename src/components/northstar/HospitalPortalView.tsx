import { type User } from "firebase/auth";
import { Building2, FileText, LogIn, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  deleteClinicPolicy,
  deleteHospitalPatientRecord,
  saveClinicPolicy,
  saveHospitalPatientRecord,
  seedSampleHospitalAndRecords,
  subscribeAllHospitalsAdmin,
  subscribeClinicPolicies,
  subscribeHospitalRecordsByHospital,
  subscribeHospitalRequest,
  submitHospitalOnboardingRequest,
  type CareStatus,
  type ClinicPolicyNoteRecord,
  type HospitalFacilityRecord,
  type HospitalOnboardingRequestRecord,
  type HospitalPatientRecord,
  type HospitalStaffLinkRecord,
} from "../../lib/firestore-service";

type HospitalPortalViewProps = {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  isPrimaryAdmin: boolean;
  staffLink: HospitalStaffLinkRecord | null;
  onSignIn: () => void;
  onRolesChanged: () => Promise<void>;
};

type PortalSection = "directory" | "guidance";

const CARE_STATUSES: CareStatus[] = ["Active Care", "Pre-Op", "Discharged", "Follow-Up Due"];

const EMPTY_FORM = {
  patientName: "",
  patientEmail: "",
  mrnLast4: "",
  careStatus: "Active Care" as CareStatus,
  primaryDiagnosis: "",
  careSummary: "",
  medicationsSummary: "",
  allergies: "",
  recentLabs: "",
  followUpDate: "",
  clinicianName: "",
};

function formatUiError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: unknown };
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return err.message || fallback;
}

export function HospitalPortalView({
  user,
  authReady,
  signingIn,
  isPrimaryAdmin,
  staffLink,
  onSignIn,
  onRolesChanged,
}: HospitalPortalViewProps) {
  const isSignedIn = Boolean(user && user.emailVerified);

  const [portalSection, setPortalSection] = useState<PortalSection>("directory");
  const [adminHospitals, setAdminHospitals] = useState<HospitalFacilityRecord[]>([]);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>("");
  const [onboardingReq, setOnboardingReq] = useState<HospitalOnboardingRequestRecord | null>(null);

  const [records, setRecords] = useState<HospitalPatientRecord[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | CareStatus>("All");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Clinic guidance notes state
  const [allPolicies, setAllPolicies] = useState<ClinicPolicyNoteRecord[]>([]);
  const [editingPolicyId, setEditingPolicyId] = useState<string | null>(null);
  const [policyTitle, setPolicyTitle] = useState("");
  const [policyGuidance, setPolicyGuidance] = useState("");
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Hospital onboarding form state
  const [reqHospitalName, setReqHospitalName] = useState("");
  const [reqCity, setReqCity] = useState("");
  const [reqDepartment, setReqDepartment] = useState("");
  const [reqPhone, setReqPhone] = useState("");
  const [submittingReq, setSubmittingReq] = useState(false);

  // Load approved hospitals for Admin, or pending request for unlinked staff
  useEffect(() => {
    if (!authReady || !isSignedIn || !user?.uid) {
      setAdminHospitals([]);
      setOnboardingReq(null);
      setSelectedRecordId(null);
      setEditingId(null);
      setForm(EMPTY_FORM);
      setNotice(null);
      setFormError(null);
      setEditingPolicyId(null);
      setPolicyTitle("");
      setPolicyGuidance("");
      return;
    }

    if (isPrimaryAdmin) {
      return subscribeAllHospitalsAdmin((list) => {
        setAdminHospitals(list);
        if (!selectedHospitalId && list.length > 0) {
          const approved = list.find((h) => h.status === "approved") ?? list[0];
          setSelectedHospitalId(approved.id);
        }
      });
    }

    if (!staffLink) {
      return subscribeHospitalRequest(user.uid, setOnboardingReq);
    }
  }, [authReady, isSignedIn, user?.uid, isPrimaryAdmin, staffLink, selectedHospitalId]);

  const activeHospital = useMemo(() => {
    if (staffLink && !isPrimaryAdmin) {
      return {
        id: staffLink.hospitalId,
        name: staffLink.hospitalName,
        subtitle: staffLink.roleTitle,
      };
    }
    if (isPrimaryAdmin) {
      const found =
        adminHospitals.find((h) => h.id === selectedHospitalId) ??
        adminHospitals.find((h) => h.status === "approved") ??
        adminHospitals[0];
      if (found) {
        return {
          id: found.id,
          name: found.name,
          subtitle: `${found.department} · ${found.city}`,
        };
      }
    }
    return null;
  }, [staffLink, isPrimaryAdmin, adminHospitals, selectedHospitalId]);

  // Subscribe to hospital patient records & clinic policies
  useEffect(() => {
    if (!authReady || !isSignedIn || !activeHospital?.id) {
      setRecords([]);
      setAllPolicies([]);
      return;
    }
    const unsubRecords = subscribeHospitalRecordsByHospital(activeHospital.id, setRecords);
    const unsubPolicies = subscribeClinicPolicies(setAllPolicies);
    return () => {
      unsubRecords();
      unsubPolicies();
    };
  }, [authReady, isSignedIn, activeHospital?.id]);

  const hospitalPolicies = useMemo(() => {
    if (!activeHospital?.id) return [];
    return allPolicies.filter((p) => p.hospitalId === activeHospital.id);
  }, [allPolicies, activeHospital?.id]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      if (statusFilter !== "All" && rec.careStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        rec.patientName.toLowerCase().includes(q) ||
        rec.patientEmail.toLowerCase().includes(q) ||
        rec.mrnLast4.toLowerCase().includes(q) ||
        rec.primaryDiagnosis.toLowerCase().includes(q)
      );
    });
  }, [records, search, statusFilter]);

  const selectedRecord = useMemo(() => {
    if (!selectedRecordId) return filteredRecords[0] ?? null;
    return filteredRecords.find((r) => r.id === selectedRecordId) ?? filteredRecords[0] ?? null;
  }, [filteredRecords, selectedRecordId]);

  const stats = useMemo(() => {
    return {
      total: records.length,
      active: records.filter((r) => r.careStatus === "Active Care").length,
      followUp: records.filter((r) => r.careStatus === "Follow-Up Due").length,
      preOpOrDischarged: records.filter(
        (r) => r.careStatus === "Pre-Op" || r.careStatus === "Discharged",
      ).length,
    };
  }, [records]);

  function startEdit(rec: HospitalPatientRecord) {
    setSelectedRecordId(rec.id);
    setEditingId(rec.id);
    setForm({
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
    });
    setFormError(null);
    setNotice(null);
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  }

  async function handleSaveRecord(e: FormEvent) {
    e.preventDefault();
    if (!user?.uid || !user.email || !activeHospital) return;
    if (
      !form.patientName.trim() ||
      !form.patientEmail.trim().includes("@") ||
      !form.mrnLast4.trim() ||
      !form.primaryDiagnosis.trim() ||
      !form.careSummary.trim()
    ) {
      setFormError("Please complete patient name, valid email, MRN, diagnosis, and care summary.");
      return;
    }

    setSaving(true);
    setFormError(null);
    setNotice(null);
    try {
      const savedId = await saveHospitalPatientRecord({
        recordId: editingId ?? undefined,
        hospitalId: activeHospital.id,
        hospitalName: activeHospital.name,
        patientName: form.patientName,
        patientEmail: form.patientEmail,
        mrnLast4: form.mrnLast4,
        careStatus: form.careStatus,
        primaryDiagnosis: form.primaryDiagnosis,
        careSummary: form.careSummary,
        medicationsSummary: form.medicationsSummary,
        allergies: form.allergies,
        recentLabs: form.recentLabs,
        followUpDate: form.followUpDate,
        clinicianName: form.clinicianName,
        uploadedByUid: user.uid,
        uploadedByEmail: user.email,
      });
      setSelectedRecordId(savedId);
      setNotice(
        editingId
          ? "Patient care summary updated in Firebase."
          : "Patient care summary uploaded. Matching patients will automatically see tailored context.",
      );
      resetForm();
    } catch (err) {
      setFormError(formatUiError(err, "Could not save hospital record."));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(rec: HospitalPatientRecord) {
    setNotice(null);
    await deleteHospitalPatientRecord(rec.id);
    if (editingId === rec.id) resetForm();
    if (selectedRecordId === rec.id) setSelectedRecordId(null);
  }

  async function handleSavePolicySubmit(e: FormEvent) {
    e.preventDefault();
    if (!user?.uid || !activeHospital || !policyTitle.trim() || !policyGuidance.trim()) return;
    setSavingPolicy(true);
    setNotice(null);
    setFormError(null);
    try {
      await saveClinicPolicy({
        policyId: editingPolicyId ?? undefined,
        hospitalId: activeHospital.id,
        hospitalName: activeHospital.name,
        title: policyTitle,
        guidance: policyGuidance,
        updatedByUid: user.uid,
      });
      setNotice(
        editingPolicyId
          ? "Clinic guidance updated."
          : "Clinic guidance published for linked patients.",
      );
      setEditingPolicyId(null);
      setPolicyTitle("");
      setPolicyGuidance("");
    } catch (err) {
      setFormError(formatUiError(err, "Could not save clinic guidance."));
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleSeedSample() {
    if (!user?.uid || !user.email) return;
    setSeeding(true);
    setFormError(null);
    setNotice(null);
    try {
      const existing = adminHospitals.find((h) => h.id === activeHospital?.id) ?? null;
      const hospId = await seedSampleHospitalAndRecords({
        actorUid: user.uid,
        actorEmail: user.email,
        existingHospital: existing,
      });
      setSelectedHospitalId(hospId);
      await onRolesChanged();
      setNotice(
        `Sample hospital records loaded (including a demo chart linked to ${user.email.toLowerCase()}).`,
      );
    } catch (err) {
      setFormError(formatUiError(err, "Could not load sample records."));
    } finally {
      setSeeding(false);
    }
  }

  async function handleRequestSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (
      reqHospitalName.trim().length < 2 ||
      !reqCity.trim() ||
      !reqDepartment.trim() ||
      reqPhone.trim().length < 3
    ) {
      setFormError("Please enter hospital name, city, department, and phone number.");
      return;
    }
    setSubmittingReq(true);
    setFormError(null);
    try {
      await submitHospitalOnboardingRequest({
        user,
        hospitalName: reqHospitalName,
        city: reqCity,
        department: reqDepartment,
        contactPhone: reqPhone,
      });
    } catch (err) {
      setFormError(formatUiError(err, "Could not submit onboarding request."));
    } finally {
      setSubmittingReq(false);
    }
  }

  // Unauthenticated Hospital Login View
  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-4xl py-6">
        <div className="grid grid-cols-1 gap-8 rounded-2xl border border-border bg-card p-8 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div className="space-y-4">
            <div className="text-xs font-semibold text-primary">Independent Hospital Workspace</div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Hospital care-coordination portal
            </h1>
            <p className="text-base leading-relaxed text-muted-foreground">
              Sign in with your verified hospital staff Google account to manage patient discharge
              instructions, lab highlights, clinic guidance notes, and follow-up schedules in
              Firestore—independently of the patient chat.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                <LogIn aria-hidden="true" className="h-4 w-4" />
                <span>{signingIn ? "Signing in…" : "Sign in to Hospital Portal"}</span>
              </button>
            </div>
          </div>

          <div className="border-t border-border pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            <h2 className="text-sm font-semibold text-foreground">What hospitals manage here</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-muted-foreground">
              <li>
                • Patient flow status across Active Care, Pre-Op, Discharged, and Follow-Up Due
              </li>
              <li>
                • Structured discharge instructions, recent labs, allergies, and follow-up dates
              </li>
              <li>• Clinic hours, nurse lines, and local guidance notes for linked patients</li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  // Signed in, awaiting hospital link (unless Primary Admin)
  if (!activeHospital && !isPrimaryAdmin) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-3">
            <Building2 aria-hidden="true" className="h-6 w-6 text-primary" />
            <div>
              <h1 className="text-xl font-semibold text-foreground">Hospital facility access</h1>
              <p className="text-sm text-muted-foreground">
                Signed in as {user?.email} · Request affiliation or wait for admin approval.
              </p>
            </div>
          </div>

          {onboardingReq ? (
            <div className="mt-6 border-t border-border pt-5">
              <div className="text-sm font-semibold text-foreground">
                Affiliation request status:{" "}
                <span
                  className={
                    onboardingReq.status === "rejected"
                      ? "text-danger"
                      : onboardingReq.status === "approved"
                        ? "text-primary"
                        : "text-warn-foreground"
                  }
                >
                  {onboardingReq.status.toUpperCase()}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {onboardingReq.hospitalName} · {onboardingReq.department} · {onboardingReq.city} (
                {onboardingReq.contactPhone})
              </p>
              {onboardingReq.status === "approved" && (
                <button
                  type="button"
                  onClick={() => void onRolesChanged()}
                  className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                >
                  Enter Hospital Portal
                </button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleRequestSubmit}
              className="mt-6 space-y-4 border-t border-border pt-5"
            >
              <p className="text-sm text-muted-foreground">
                Your account is not yet assigned to an approved hospital. Submit your facility
                details for administrator verification.
              </p>
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-danger/40 bg-danger-surface px-4 py-2.5 text-sm text-danger"
                >
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="req-hosp" className="block text-xs font-semibold text-foreground">
                    Hospital / Clinic Name
                  </label>
                  <input
                    id="req-hosp"
                    type="text"
                    required
                    maxLength={140}
                    value={reqHospitalName}
                    onChange={(e) => setReqHospitalName(e.target.value)}
                    placeholder="Harborview Medical Center"
                    className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
                <div>
                  <label htmlFor="req-dept" className="block text-xs font-semibold text-foreground">
                    Department
                  </label>
                  <input
                    id="req-dept"
                    type="text"
                    required
                    maxLength={120}
                    value={reqDepartment}
                    onChange={(e) => setReqDepartment(e.target.value)}
                    placeholder="Outpatient Care Navigation"
                    className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
                <div>
                  <label htmlFor="req-city" className="block text-xs font-semibold text-foreground">
                    City &amp; State
                  </label>
                  <input
                    id="req-city"
                    type="text"
                    required
                    maxLength={100}
                    value={reqCity}
                    onChange={(e) => setReqCity(e.target.value)}
                    placeholder="Seattle, WA"
                    className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
                <div>
                  <label
                    htmlFor="req-phone"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Care Desk Phone
                  </label>
                  <input
                    id="req-phone"
                    type="text"
                    required
                    maxLength={40}
                    value={reqPhone}
                    onChange={(e) => setReqPhone(e.target.value)}
                    placeholder="(206) 555-0148"
                    className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submittingReq}
                className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {submittingReq ? "Submitting…" : "Request hospital access"}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header & Hospital Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-xs font-semibold text-primary">
            {activeHospital ? activeHospital.subtitle : "Hospital portal"}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {activeHospital ? activeHospital.name : "Hospital care-coordination portal"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage patient care summaries, labs, follow-up schedules, and clinic guidance
            independently. Records auto-link by verified patient email.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {activeHospital && (
            <div
              role="tablist"
              aria-label="Hospital portal sections"
              className="flex items-center gap-1 rounded-xl bg-secondary p-1"
            >
              {(
                [
                  { id: "directory", label: `Patient directory (${records.length})` },
                  {
                    id: "guidance",
                    label:
                      hospitalPolicies.length > 0
                        ? `Clinic guidance (${hospitalPolicies.length})`
                        : "Clinic guidance",
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={portalSection === tab.id}
                  onClick={() => setPortalSection(tab.id)}
                  className={
                    "min-h-9 rounded-lg px-3 py-1 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors " +
                    (portalSection === tab.id
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground")
                  }
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {isPrimaryAdmin && adminHospitals.length > 0 && (
            <select
              aria-label="Select hospital workspace"
              value={activeHospital?.id ?? ""}
              onChange={(e) => {
                setSelectedHospitalId(e.target.value);
                setSelectedRecordId(null);
                resetForm();
              }}
              className="min-h-10 rounded-xl border border-input bg-card px-3 py-2 text-sm text-foreground"
            >
              {adminHospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.status})
                </option>
              ))}
            </select>
          )}
          {isPrimaryAdmin && (
            <button
              type="button"
              onClick={() => void handleSeedSample()}
              disabled={seeding}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
            >
              <Upload aria-hidden="true" className="h-4 w-4 text-primary" />
              <span>{seeding ? "Loading samples…" : "Load sample records"}</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-primary/30 bg-accent px-4 py-3 text-sm text-accent-foreground"
        >
          {notice}
        </div>
      )}

      {!activeHospital ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center">
          <p className="text-base font-semibold text-foreground">No hospital registered yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Click &ldquo;Load sample records&rdquo; above or create a hospital in the Admin console
            to begin uploading patient care plans.
          </p>
        </div>
      ) : portalSection === "directory" ? (
        <>
          {/* Single-elevation hairline-divided KPI Strip */}
          <div className="grid grid-cols-2 divide-y divide-border rounded-2xl border border-border bg-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {[
              { label: "Total patients", value: stats.total },
              { label: "Active care", value: stats.active },
              { label: "Follow-up due", value: stats.followUp },
              { label: "Pre-Op / Discharged", value: stats.preOpOrDischarged },
            ].map((item) => (
              <div key={item.label} className="px-5 py-4">
                <div className="text-xs font-medium text-muted-foreground">{item.label}</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)]">
            {/* Left: Interactive Patient Directory + Selected Chart Snapshot */}
            <div className="space-y-6">
              <section className="rounded-2xl border border-border bg-card p-5">
                <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                      type="search"
                      aria-label="Search hospital patient directory"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search patient, email, MRN, or diagnosis…"
                      className="min-h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm text-foreground outline-none focus:border-ring"
                    />
                  </div>
                  <div
                    role="group"
                    aria-label="Filter patient flow status"
                    className="flex flex-wrap items-center gap-1 rounded-xl bg-secondary p-1"
                  >
                    {(["All", ...CARE_STATUSES] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={
                          "min-h-8 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors " +
                          (statusFilter === st
                            ? "bg-card text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground")
                        }
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredRecords.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-base font-medium text-foreground">
                      No matching patient care records
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Upload a care plan on the right or load sample records to test the directory.
                    </p>
                  </div>
                ) : (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                          <th className="py-3 pr-3">Patient &amp; MRN</th>
                          <th className="py-3 pr-3">Status</th>
                          <th className="py-3 pr-3">Diagnosis &amp; Labs</th>
                          <th className="py-3 pr-3">Follow-up</th>
                          <th className="py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {filteredRecords.map((rec) => {
                          const isSelected = selectedRecord?.id === rec.id;
                          return (
                            <tr
                              key={rec.id}
                              onClick={() => setSelectedRecordId(rec.id)}
                              className={
                                "cursor-pointer align-top transition-colors " +
                                (isSelected ? "bg-accent/55" : "hover:bg-muted/40")
                              }
                            >
                              <td className="py-3 pr-3">
                                <div className="font-medium text-foreground">{rec.patientName}</div>
                                <div className="font-mono text-xs tabular-nums text-muted-foreground">
                                  MRN-{rec.mrnLast4} · {rec.patientEmail}
                                </div>
                              </td>
                              <td className="py-3 pr-3 whitespace-nowrap">
                                <span
                                  className={
                                    "text-xs font-semibold " +
                                    (rec.careStatus === "Follow-Up Due"
                                      ? "text-warn-foreground"
                                      : rec.careStatus === "Active Care"
                                        ? "text-primary"
                                        : "text-foreground")
                                  }
                                >
                                  {rec.careStatus}
                                </span>
                              </td>
                              <td className="py-3 pr-3">
                                <div className="font-medium text-foreground">
                                  {rec.primaryDiagnosis}
                                </div>
                                {rec.recentLabs && (
                                  <div className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                                    {rec.recentLabs}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 pr-3 font-mono text-xs tabular-nums whitespace-nowrap text-muted-foreground">
                                {rec.followUpDate || "—"}
                              </td>
                              <td
                                className="py-3 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => startEdit(rec)}
                                    aria-label={`Edit ${rec.patientName}`}
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                                  >
                                    <Pencil aria-hidden="true" className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDelete(rec)}
                                    aria-label={`Delete ${rec.patientName}`}
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-danger"
                                  >
                                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {selectedRecord && (
                <section
                  aria-label="Selected patient chart snapshot"
                  className="rounded-2xl border border-border bg-card p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
                    <div>
                      <div className="text-xs font-semibold text-primary">
                        Patient Snapshot · MRN-{selectedRecord.mrnLast4}
                      </div>
                      <h2 className="text-base font-semibold text-foreground">
                        {selectedRecord.patientName} — {selectedRecord.primaryDiagnosis}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEdit(selectedRecord)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
                    >
                      <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>Load into editor</span>
                    </button>
                  </div>

                  <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <dt className="text-xs font-semibold text-muted-foreground">
                        Care Navigation Summary
                      </dt>
                      <dd className="mt-0.5 leading-relaxed text-foreground">
                        {selectedRecord.careSummary}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        Documented Medications
                      </dt>
                      <dd className="mt-0.5 text-xs text-foreground">
                        {selectedRecord.medicationsSummary || "None documented"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        Recent Labs &amp; Vitals
                      </dt>
                      <dd className="mt-0.5 text-xs text-foreground">
                        {selectedRecord.recentLabs || "None documented"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">Allergies</dt>
                      <dd className="mt-0.5 text-xs font-medium text-danger">
                        {selectedRecord.allergies || "No known allergies documented"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-muted-foreground">
                        Clinician &amp; Follow-up
                      </dt>
                      <dd className="mt-0.5 font-mono text-xs tabular-nums text-foreground">
                        {selectedRecord.clinicianName || "Care team"} ·{" "}
                        {selectedRecord.followUpDate || "No date set"}
                      </dd>
                    </div>
                  </dl>
                </section>
              )}
            </div>

            {/* Right: Patient Care Upload & Update Form */}
            <section className="h-fit rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    {editingId ? "Update patient record" : "Upload patient care summary"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Stored in Firestore under {activeHospital.name}
                  </p>
                </div>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    New record
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveRecord} className="mt-4 space-y-3.5">
                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-danger/40 bg-danger-surface px-3.5 py-2.5 text-xs text-danger"
                  >
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="hp-name"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Patient Name
                    </label>
                    <input
                      id="hp-name"
                      type="text"
                      required
                      maxLength={120}
                      value={form.patientName}
                      onChange={(e) => setForm((f) => ({ ...f, patientName: e.target.value }))}
                      placeholder="Jordan Taylor"
                      className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="hp-email"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Patient Google Email (auto-links)
                    </label>
                    <input
                      id="hp-email"
                      type="email"
                      required
                      maxLength={254}
                      value={form.patientEmail}
                      onChange={(e) => setForm((f) => ({ ...f, patientEmail: e.target.value }))}
                      placeholder="patient@example.com"
                      className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="hp-mrn" className="block text-xs font-semibold text-foreground">
                      MRN (last 4)
                    </label>
                    <input
                      id="hp-mrn"
                      type="text"
                      required
                      maxLength={24}
                      value={form.mrnLast4}
                      onChange={(e) => setForm((f) => ({ ...f, mrnLast4: e.target.value }))}
                      placeholder="4821"
                      className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 font-mono text-sm text-foreground"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="hp-status"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Care Status
                    </label>
                    <select
                      id="hp-status"
                      value={form.careStatus}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, careStatus: e.target.value as CareStatus }))
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                    >
                      {CARE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="hp-followup"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Follow-Up Date
                    </label>
                    <input
                      id="hp-followup"
                      type="date"
                      value={form.followUpDate}
                      onChange={(e) => setForm((f) => ({ ...f, followUpDate: e.target.value }))}
                      className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 font-mono text-sm text-foreground"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="hp-dx" className="block text-xs font-semibold text-foreground">
                    Primary Diagnosis / Care Focus
                  </label>
                  <input
                    id="hp-dx"
                    type="text"
                    required
                    maxLength={200}
                    value={form.primaryDiagnosis}
                    onChange={(e) => setForm((f) => ({ ...f, primaryDiagnosis: e.target.value }))}
                    placeholder="Type 2 diabetes & hypertension follow-up"
                    className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>

                <div>
                  <label
                    htmlFor="hp-summary"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Discharge / Care Navigation Summary
                  </label>
                  <textarea
                    id="hp-summary"
                    rows={3}
                    required
                    maxLength={2000}
                    value={form.careSummary}
                    onChange={(e) => setForm((f) => ({ ...f, careSummary: e.target.value }))}
                    placeholder="Key instructions, monitoring notes, and topics for next clinic visit…"
                    className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="hp-labs"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Recent Labs / Vitals
                    </label>
                    <input
                      id="hp-labs"
                      type="text"
                      maxLength={600}
                      value={form.recentLabs}
                      onChange={(e) => setForm((f) => ({ ...f, recentLabs: e.target.value }))}
                      placeholder="A1C 7.4%, eGFR 68, BP 132/82"
                      className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="hp-clinician"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Attending Clinician
                    </label>
                    <input
                      id="hp-clinician"
                      type="text"
                      maxLength={120}
                      value={form.clinicianName}
                      onChange={(e) => setForm((f) => ({ ...f, clinicianName: e.target.value }))}
                      placeholder="Dr. Maya Patel, MD"
                      className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="hp-meds"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Documented Medications
                    </label>
                    <input
                      id="hp-meds"
                      type="text"
                      maxLength={800}
                      value={form.medicationsSummary}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, medicationsSummary: e.target.value }))
                      }
                      placeholder="Metformin ER 500mg, Lisinopril 10mg"
                      className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="hp-allergies"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Allergies
                    </label>
                    <input
                      id="hp-allergies"
                      type="text"
                      maxLength={300}
                      value={form.allergies}
                      onChange={(e) => setForm((f) => ({ ...f, allergies: e.target.value }))}
                      placeholder="Penicillin, or None documented"
                      className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                    <span>
                      {saving
                        ? "Saving to Firebase…"
                        : editingId
                          ? "Save changes"
                          : "Upload patient record"}
                    </span>
                  </button>
                </div>
              </form>
            </section>
          </div>
        </>
      ) : (
        /* SECTION 2: HOSPITAL CLINIC GUIDANCE */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <section className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-start gap-2.5 border-b border-border pb-4">
              <FileText aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Published guidance for {activeHospital.name}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Clinic hours, nurse triage numbers, and scheduling instructions automatically
                  included when linked patients chat with Northstar.
                </p>
              </div>
            </div>

            {hospitalPolicies.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No clinic guidance notes published yet. Add your nurse line, lab hours, or
                appointment prep reminders on the right.
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {hospitalPolicies.map((pol) => (
                  <li key={pol.id} className="flex items-start justify-between gap-4 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-foreground">{pol.title}</div>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {pol.guidance}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPolicyId(pol.id);
                          setPolicyTitle(pol.title);
                          setPolicyGuidance(pol.guidance);
                        }}
                        aria-label={`Edit policy ${pol.title}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteClinicPolicy(pol.id)}
                        aria-label={`Delete policy ${pol.title}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-danger"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="h-fit rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  {editingPolicyId ? "Edit clinic guidance" : "Add clinic guidance note"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Non-PHI operational instructions only
                </p>
              </div>
              {editingPolicyId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPolicyId(null);
                    setPolicyTitle("");
                    setPolicyGuidance("");
                  }}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  New note
                </button>
              )}
            </div>

            <form onSubmit={handleSavePolicySubmit} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="pol-title" className="block text-xs font-semibold text-foreground">
                  Guidance Title
                </label>
                <input
                  id="pol-title"
                  type="text"
                  required
                  maxLength={140}
                  value={policyTitle}
                  onChange={(e) => setPolicyTitle(e.target.value)}
                  placeholder="Outpatient Nurse Triage & Lab Hours"
                  className="mt-1 min-h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              <div>
                <label htmlFor="pol-body" className="block text-xs font-semibold text-foreground">
                  Instructions for Companion
                </label>
                <textarea
                  id="pol-body"
                  rows={4}
                  required
                  maxLength={800}
                  value={policyGuidance}
                  onChange={(e) => setPolicyGuidance(e.target.value)}
                  placeholder="For non-urgent medication questions call the Harborview nurse line at (206) 555-0148 Monday–Friday 8am–5pm. Fasting labs open at 7:00am."
                  className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              <button
                type="submit"
                disabled={savingPolicy || !policyTitle.trim() || !policyGuidance.trim()}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                <span>
                  {savingPolicy
                    ? "Saving…"
                    : editingPolicyId
                      ? "Save guidance changes"
                      : "Publish clinic guidance"}
                </span>
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
