export type PrivacyActionKind = "clear" | "delete";

export type AccountRoleFlags = {
  isPrimaryAdmin: boolean;
  isSecondaryAdmin: boolean;
  isHospitalStaff: boolean;
};

export type DeleteEligibility = {
  allowed: boolean;
  blockedReason: string | null;
  roleWarning: string | null;
};

export type PersonalDataCounts = {
  sessionsCount: number;
  visitQuestionsCount: number;
  checkInsCount: number;
  memoriesCount: number;
  hospitalRecordsCount: number;
};

export type PrivacySummary = {
  totalPersonalItems: number;
  hasPersonalData: boolean;
  erasedSummaryItems: Array<{ label: string; count: number }>;
  preservedHospitalCount: number;
};

export const CLEAR_CONFIRM_PHRASE = "CLEAR";
export const DELETE_CONFIRM_PHRASE = "DELETE";

export function isConfirmationPhraseValid(action: PrivacyActionKind, typed: string): boolean {
  const expected = action === "clear" ? CLEAR_CONFIRM_PHRASE : DELETE_CONFIRM_PHRASE;
  return typed.trim() === expected;
}

export function canDeleteAccountSelfService(flags: AccountRoleFlags): DeleteEligibility {
  if (flags.isPrimaryAdmin) {
    return {
      allowed: false,
      blockedReason:
        "The Primary Admin account cannot be self-deleted from inside the app so platform administration cannot be locked out. You can still clear personal chat and check-in history above.",
      roleWarning: null,
    };
  }

  if (flags.isSecondaryAdmin && flags.isHospitalStaff) {
    return {
      allowed: true,
      blockedReason: null,
      roleWarning:
        "You currently hold Secondary Admin and Hospital Staff permissions. Deleting your account permanently revokes your login; an administrator would need to re-grant access if you return.",
    };
  }

  if (flags.isSecondaryAdmin) {
    return {
      allowed: true,
      blockedReason: null,
      roleWarning:
        "You currently hold Secondary Admin access. Deleting your account removes this login; the Primary Admin would need to re-invite you if you return.",
    };
  }

  if (flags.isHospitalStaff) {
    return {
      allowed: true,
      blockedReason: null,
      roleWarning:
        "You currently have active Hospital Staff portal access. Deleting your login does not remove uploaded clinic records, and your hospital may need to re-link your staff account if you return.",
    };
  }

  return {
    allowed: true,
    blockedReason: null,
    roleWarning: null,
  };
}

export function buildPrivacySummary(counts: PersonalDataCounts): PrivacySummary {
  const erasedSummaryItems = [
    { label: "Saved conversations", count: Math.max(0, counts.sessionsCount) },
    { label: "Visit-prep questions", count: Math.max(0, counts.visitQuestionsCount) },
    { label: "Home health check-ins", count: Math.max(0, counts.checkInsCount) },
    { label: "Care memory notes", count: Math.max(0, counts.memoriesCount) },
  ];
  const totalPersonalItems = erasedSummaryItems.reduce((sum, item) => sum + item.count, 0);
  return {
    totalPersonalItems,
    hasPersonalData: totalPersonalItems > 0,
    erasedSummaryItems,
    preservedHospitalCount: Math.max(0, counts.hospitalRecordsCount),
  };
}

export function chunkArray<T>(items: T[], size = 400): T[][] {
  if (size <= 0) throw new Error("Chunk size must be positive");
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
