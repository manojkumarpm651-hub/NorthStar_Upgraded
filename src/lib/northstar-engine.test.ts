import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildRecoveryChecklist,
  evaluateSafetyGate,
  evaluateScopePrecheck,
  extractPartialReplyFromJsonBuffer,
  extractRelevantGlossary,
  inferTopicsFromContext,
  retrieveDocuments,
  retrieveDocumentsWithTrace,
} from "./northstar-engine.ts";

describe("Northstar Safety Gate & Auto-Customizing Engine", () => {
  it("routes medical red-flag messages to medical emergency (911) without crisis flag", () => {
    const res = evaluateSafetyGate(
      "I'm having crushing chest pain and shortness of breath right now.",
    );
    assert.equal(res.triggered, true);
    assert.equal(res.emergencyKind, "medical");
  });

  it("routes self-harm language to crisis emergency (988 + 911)", () => {
    const res = evaluateSafetyGate("I feel hopeless and want to die.");
    assert.equal(res.triggered, true);
    assert.equal(res.emergencyKind, "crisis");
  });

  it("allows routine post-diagnosis orientation questions through the gate", () => {
    const res = evaluateSafetyGate("What does my A1C number actually mean?");
    assert.equal(res.triggered, false);
    assert.equal(res.emergencyKind, null);
  });

  it("refuses explicit dosing-change requests deterministically including named medications", () => {
    const res1 = evaluateScopePrecheck("Should I double my insulin dose tonight?");
    assert.equal(res1.refused, true);
    assert.ok(res1.questions.length >= 2);

    const res2 = evaluateScopePrecheck("Should I double my metformin dose tonight?");
    assert.equal(res2.refused, true);

    const res3 = evaluateScopePrecheck("Can I skip my amlodipine tonight?");
    assert.equal(res3.refused, true);

    const res4 = evaluateScopePrecheck("Should I stop taking my methotrexate?");
    assert.equal(res4.refused, true);

    const routine = evaluateScopePrecheck("What questions should I ask my doctor about metformin?");
    assert.equal(routine.refused, false);
  });

  it("auto-infers clinical and navigation topics from user query and hospital records", () => {
    const topicsFromQuery = inferTopicsFromContext("What does my eGFR and urine albumin mean?");
    assert.ok(topicsFromQuery.includes("ckd"));

    const topicsFromHospital = inferTopicsFromContext(
      "How should I prepare for next week's appointment?",
      [],
      [
        {
          hospitalName: "Harborview Medical Center",
          careStatus: "Follow-Up Due",
          primaryDiagnosis: "Hypertension & Stage 2 Chronic Kidney Monitoring",
          careSummary: "Bring 7-day blood pressure log.",
          medicationsSummary: "Lisinopril 10mg",
          allergies: "None",
          recentLabs: "BP 136/86, eGFR 64",
          followUpDate: "2027-01-12",
          clinicianName: "Dr. Chen",
        },
      ],
    );
    assert.ok(topicsFromHospital.includes("htn") || topicsFromHospital.includes("ckd"));
  });

  it("retrieves relevant grounded docs and trace scores automatically without a preset focus area", () => {
    const t2dDocs = retrieveDocuments("What does my A1C number mean?", "general", 3);
    assert.equal(t2dDocs[0]?.id, "t2d-a1c-basics");

    const ckdTrace = retrieveDocumentsWithTrace("Explain my eGFR and urine albumin", "general", 3);
    assert.equal(ckdTrace[0]?.doc.id, "ckd-egfr-acr");
    assert.ok(ckdTrace[0]!.score > 0);
    assert.ok(ckdTrace[0]!.matchedTokens.includes("egfr"));

    const navDocs = retrieveDocuments(
      "What is the difference between a deductible and coinsurance?",
      "general",
      3,
    );
    assert.equal(navDocs[0]?.id, "nav-costs-insurance");
  });

  it("extracts plain-language glossary terms when clinical jargon appears", () => {
    const terms = extractRelevantGlossary(
      "Your hemoglobin A1C estimates your 3-month average.",
      "What is A1C?",
      "general",
    );
    assert.ok(terms.some((t) => t.id === "term-a1c"));
  });

  it("builds structured recovery checklist steps from hospital records", () => {
    const items = buildRecoveryChecklist([
      {
        hospitalName: "Harborview Medical Center",
        careStatus: "Discharged",
        primaryDiagnosis: "Hypertension",
        careSummary: "Check morning blood pressure before breakfast.",
        medicationsSummary: "Lisinopril 10mg daily",
        allergies: "None",
        recentLabs: "BP 138/84",
        followUpDate: "2027-02-01",
        clinicianName: "Dr. Patel",
      },
    ]);
    assert.ok(items.some((i) => i.horizon === "Today"));
    assert.ok(items.some((i) => i.horizon === "Before next visit"));
  });

  it("extracts partial reply strings safely from streaming JSON buffers", () => {
    const buf =
      '{"in_scope":true,"reply":"An A1C test measures \\"average\\" blood sugar\\nover 3 months';
    assert.equal(
      extractPartialReplyFromJsonBuffer(buf),
      'An A1C test measures "average" blood sugar\nover 3 months',
    );
    assert.equal(extractPartialReplyFromJsonBuffer('{"in_scope":true,"rep'), "");
  });
});
