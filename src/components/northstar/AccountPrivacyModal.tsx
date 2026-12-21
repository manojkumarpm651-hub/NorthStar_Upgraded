import { type User } from "firebase/auth";
import { Building2, ShieldAlert, Trash2, UserX, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import {
  buildPrivacySummary,
  canDeleteAccountSelfService,
  CLEAR_CONFIRM_PHRASE,
  DELETE_CONFIRM_PHRASE,
  isConfirmationPhraseValid,
  type PrivacyActionKind,
} from "../../lib/account-privacy";
import { type AdminTier } from "../../lib/firestore-service";

type AccountPrivacyModalProps = {
  open: boolean;
  user: User;
  adminTier: AdminTier;
  isHospitalStaff: boolean;
  sessionsCount: number;
  visitQuestionsCount: number;
  checkInsCount: number;
  memoriesCount: number;
  hospitalRecordsCount: number;
  onClose: () => void;
  onClearPersonalData: () => Promise<{ deletedCount: number }>;
  onDeleteAccount: () => Promise<{ deletedCount: number }>;
};

export function AccountPrivacyModal({
  open,
  user,
  adminTier,
  isHospitalStaff,
  sessionsCount,
  visitQuestionsCount,
  checkInsCount,
  memoriesCount,
  hospitalRecordsCount,
  onClose,
  onClearPersonalData,
  onDeleteAccount,
}: AccountPrivacyModalProps) {
  const [activeStep, setActiveStep] = useState<"overview" | PrivacyActionKind>("overview");
  const [confirmText, setConfirmText] = useState("");
  const [busyAction, setBusyAction] = useState<PrivacyActionKind | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const titleId = useId();
  const confirmInputId = useId();

  useEffect(() => {
    if (!open) return;
    setActiveStep("overview");
    setConfirmText("");
    setFeedbackError(null);
    setFeedbackSuccess(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape" && !busyAction) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busyAction, onClose]);

  if (!open) return null;

  const isPrimaryAdmin = adminTier === "primary";
  const isSecondaryAdmin = adminTier === "secondary";
  const deleteEligibility = canDeleteAccountSelfService({
    isPrimaryAdmin,
    isSecondaryAdmin,
    isHospitalStaff,
  });
  const summary = buildPrivacySummary({
    sessionsCount,
    visitQuestionsCount,
    checkInsCount,
    memoriesCount,
    hospitalRecordsCount,
  });

  const roleSummary =
    adminTier === "primary"
      ? "Primary Admin"
      : adminTier === "secondary"
        ? "Secondary Admin"
        : isHospitalStaff
          ? "Hospital Staff"
          : "Patient";

  function startConfirm(kind: PrivacyActionKind) {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setConfirmText("");
    setActiveStep(kind);
  }

  async function handleSubmitAction() {
    if (activeStep === "overview" || busyAction) return;
    if (!isConfirmationPhraseValid(activeStep, confirmText)) return;

    setFeedbackError(null);
    setFeedbackSuccess(null);
    setBusyAction(activeStep);

    try {
      if (activeStep === "clear") {
        const result = await onClearPersonalData();
        setActiveStep("overview");
        setConfirmText("");
        setFeedbackSuccess(
          result.deletedCount > 0
            ? `Cleared ${result.deletedCount} personal workspace item${result.deletedCount === 1 ? "" : "s"}. Your login and clinic hospital records remain intact.`
            : "Your personal workspace was already empty. Your login and clinic hospital records remain intact.",
        );
      } else {
        await onDeleteAccount();
      }
    } catch (err) {
      setFeedbackError(
        err instanceof Error
          ? err.message
          : "Could not complete this privacy request. Please try again.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  const phraseValid =
    activeStep !== "overview" && isConfirmationPhraseValid(activeStep, confirmText);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 backdrop-blur-[2px]"
      onClick={() => {
        if (!busyAction) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-foreground">
              Account &amp; data privacy
            </h2>
            <p className="mt-1 truncate text-sm text-muted-foreground">
              {user.displayName || user.email} · {user.email} · {roleSummary}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busyAction)}
            aria-label="Close account and data privacy dialog"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        {feedbackSuccess && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-primary/35 bg-accent px-4 py-3 text-sm text-accent-foreground"
          >
            {feedbackSuccess}
          </div>
        )}

        {feedbackError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-danger/40 bg-danger-surface px-4 py-3 text-sm text-danger"
          >
            {feedbackError}
          </div>
        )}

        {/* Data Inventory */}
        <div className="mt-5 border-t border-border/70 pt-4">
          <h3 className="text-sm font-semibold text-foreground">What is currently stored</h3>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-4">
            {summary.erasedSummaryItems.map((item) => (
              <div key={item.label} className="rounded-xl bg-background px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{item.label}</dt>
                <dd className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                  {item.count}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-accent/55 px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
            <Building2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              <strong className="font-semibold">
                Clinic-managed hospital records ({summary.preservedHospitalCount}) stay untouched:
              </strong>{" "}
              Neither clearing your history nor deleting your Northstar login deletes hospital care
              summaries uploaded by your clinic. If you sign back in later with the same verified
              email, matching hospital records will still appear.
            </span>
          </div>
        </div>

        {activeStep === "overview" ? (
          <div className="mt-5 space-y-4 border-t border-border/70 pt-5">
            {/* Option A inside C: Clear personal data */}
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-foreground">
                  Clear personal history (keep account)
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Erases saved chats, visit-prep questions, home check-ins, and care memories while
                  keeping your Google login and hospital records intact.
                </p>
              </div>
              <button
                type="button"
                onClick={() => startConfirm("clear")}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-medium text-foreground whitespace-nowrap transition-colors hover:bg-secondary"
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
                <span>Clear personal data</span>
              </button>
            </div>

            <div className="border-t border-border/70 pt-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-danger">
                    Delete Northstar account permanently
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Erases all personal records, profile settings, and your Northstar login. You
                    will start fresh if you return later, except for clinic hospital records.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startConfirm("delete")}
                  disabled={!deleteEligibility.allowed}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-danger/50 bg-danger-surface px-4 py-2 text-sm font-semibold text-danger whitespace-nowrap transition-colors hover:bg-danger hover:text-danger-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <UserX aria-hidden="true" className="h-4 w-4" />
                  <span>Delete account</span>
                </button>
              </div>

              {deleteEligibility.blockedReason && (
                <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                  {deleteEligibility.blockedReason}
                </p>
              )}

              {deleteEligibility.roleWarning && (
                <p className="mt-2.5 text-xs leading-relaxed text-warn-foreground">
                  {deleteEligibility.roleWarning}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-5 border-t border-border/70 pt-5">
            <div
              className={
                "rounded-xl border p-4 " +
                (activeStep === "delete"
                  ? "border-danger/40 bg-danger-surface/65"
                  : "border-border bg-background")
              }
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert
                  aria-hidden="true"
                  className={
                    "mt-0.5 h-5 w-5 shrink-0 " +
                    (activeStep === "delete" ? "text-danger" : "text-primary")
                  }
                />
                <div className="min-w-0 text-sm">
                  <h3 className="font-semibold text-foreground">
                    {activeStep === "clear"
                      ? "Confirm clearing personal history"
                      : "Confirm permanent account deletion"}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {activeStep === "clear"
                      ? "This immediately erases your saved chats, visit questions, home check-ins, and care memories. Your login and hospital records will not be removed."
                      : "Google will ask you to re-verify your sign-in before erasing your personal data, profile, and Northstar login. Clinic hospital records remain untouched."}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <label
                  htmlFor={confirmInputId}
                  className="block text-xs font-semibold text-foreground"
                >
                  Type{" "}
                  <span className="font-mono">
                    {activeStep === "clear" ? CLEAR_CONFIRM_PHRASE : DELETE_CONFIRM_PHRASE}
                  </span>{" "}
                  to continue
                </label>
                <input
                  id={confirmInputId}
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  disabled={Boolean(busyAction)}
                  autoComplete="off"
                  placeholder={
                    activeStep === "clear" ? CLEAR_CONFIRM_PHRASE : DELETE_CONFIRM_PHRASE
                  }
                  className="mt-1.5 w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveStep("overview");
                    setConfirmText("");
                    setFeedbackError(null);
                  }}
                  disabled={Boolean(busyAction)}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium text-foreground whitespace-nowrap hover:bg-secondary disabled:opacity-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => void handleSubmitAction()}
                  disabled={!phraseValid || Boolean(busyAction)}
                  className={
                    "inline-flex min-h-10 items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold whitespace-nowrap transition-opacity disabled:cursor-not-allowed disabled:opacity-50 " +
                    (activeStep === "delete"
                      ? "bg-danger text-danger-foreground hover:opacity-95"
                      : "bg-primary text-primary-foreground hover:opacity-95")
                  }
                >
                  {busyAction === "clear"
                    ? "Clearing data…"
                    : busyAction === "delete"
                      ? "Deleting account…"
                      : activeStep === "clear"
                        ? "Confirm clear data"
                        : "Re-verify & delete account"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
