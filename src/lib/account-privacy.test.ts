import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPrivacySummary,
  canDeleteAccountSelfService,
  chunkArray,
  isConfirmationPhraseValid,
} from "./account-privacy";

describe("account privacy guardrails and confirmation logic", () => {
  it("validates exact uppercase CLEAR and DELETE confirmation phrases", () => {
    assert.equal(isConfirmationPhraseValid("clear", "CLEAR"), true);
    assert.equal(isConfirmationPhraseValid("clear", "  CLEAR  "), true);
    assert.equal(isConfirmationPhraseValid("clear", "clear"), false);
    assert.equal(isConfirmationPhraseValid("clear", "DELETE"), false);

    assert.equal(isConfirmationPhraseValid("delete", "DELETE"), true);
    assert.equal(isConfirmationPhraseValid("delete", " DELETE "), true);
    assert.equal(isConfirmationPhraseValid("delete", "delete"), false);
    assert.equal(isConfirmationPhraseValid("delete", ""), false);
  });

  it("blocks self-service account deletion for Primary Admin", () => {
    const res = canDeleteAccountSelfService({
      isPrimaryAdmin: true,
      isSecondaryAdmin: false,
      isHospitalStaff: false,
    });
    assert.equal(res.allowed, false);
    assert.ok(res.blockedReason && res.blockedReason.includes("Primary Admin"));
  });

  it("allows account deletion for Secondary Admin and Hospital Staff with explicit warnings", () => {
    const sec = canDeleteAccountSelfService({
      isPrimaryAdmin: false,
      isSecondaryAdmin: true,
      isHospitalStaff: false,
    });
    assert.equal(sec.allowed, true);
    assert.equal(sec.blockedReason, null);
    assert.ok(sec.roleWarning && sec.roleWarning.includes("Secondary Admin"));

    const staff = canDeleteAccountSelfService({
      isPrimaryAdmin: false,
      isSecondaryAdmin: false,
      isHospitalStaff: true,
    });
    assert.equal(staff.allowed, true);
    assert.ok(staff.roleWarning && staff.roleWarning.includes("Hospital Staff"));

    const patient = canDeleteAccountSelfService({
      isPrimaryAdmin: false,
      isSecondaryAdmin: false,
      isHospitalStaff: false,
    });
    assert.equal(patient.allowed, true);
    assert.equal(patient.roleWarning, null);
  });

  it("builds accurate erased vs preserved hospital record counts", () => {
    const summary = buildPrivacySummary({
      sessionsCount: 3,
      visitQuestionsCount: 5,
      checkInsCount: 2,
      memoriesCount: 4,
      hospitalRecordsCount: 2,
    });
    assert.equal(summary.totalPersonalItems, 14);
    assert.equal(summary.hasPersonalData, true);
    assert.equal(summary.preservedHospitalCount, 2);
    assert.equal(summary.erasedSummaryItems.length, 4);

    const empty = buildPrivacySummary({
      sessionsCount: 0,
      visitQuestionsCount: 0,
      checkInsCount: 0,
      memoriesCount: 0,
      hospitalRecordsCount: 1,
    });
    assert.equal(empty.hasPersonalData, false);
    assert.equal(empty.preservedHospitalCount, 1);
  });

  it("chunks large delete lists cleanly under Firestore 500-write batch limit", () => {
    const items = Array.from({ length: 850 }, (_, i) => i);
    const chunks = chunkArray(items, 400);
    assert.equal(chunks.length, 3);
    assert.equal(chunks[0]?.length, 400);
    assert.equal(chunks[1]?.length, 400);
    assert.equal(chunks[2]?.length, 50);
  });
});
