export type TopicId = "t2d" | "breast" | "ra" | "htn" | "ckd" | "navigation";
export type ScenarioId = "general" | TopicId;

export type Scenario = {
  id: TopicId;
  label: string;
  short: string;
  subtitle: string;
  prompts: string[];
};

export type KnowledgeDoc = {
  id: string;
  source: string;
  title: string;
  scenarios: TopicId[];
  summary: string;
  content: string;
  tags: string[];
};

export type GlossaryTerm = {
  id: string;
  term: string;
  plainDefinition: string;
  patterns: string[];
  scenarios: TopicId[];
};

export const GENERAL_STARTER_PROMPTS: string[] = [
  "What does my A1C or eGFR lab result actually mean?",
  "How should I prepare questions for my upcoming clinic visit?",
  "What should I know about prior authorization or estimated care costs?",
  "How do I take an accurate blood pressure reading at home?",
];

export const SCENARIO_LABELS: Record<ScenarioId, string> = {
  general: "General care",
  t2d: "Type 2 diabetes",
  breast: "Early-stage breast cancer",
  ra: "Rheumatoid arthritis",
  htn: "Hypertension",
  ckd: "Chronic kidney disease",
  navigation: "Care & insurance",
};

export const SCENARIOS: Scenario[] = [
  {
    id: "t2d",
    label: "Type 2 diabetes",
    short: "type 2 diabetes",
    subtitle: "Understanding A1C, home blood sugar checks, and first-year care",
    prompts: [
      "What does my A1C number actually mean?",
      "How do I start tracking blood sugar at home?",
      "What questions should I ask my doctor next visit?",
    ],
  },
  {
    id: "breast",
    label: "Early-stage breast cancer",
    short: "early-stage breast cancer",
    subtitle: "Pathology terms, treatment pathways, surgical consults, and support",
    prompts: [
      "What are the common treatment paths from here?",
      "How do I prepare for a conversation about surgery?",
      "What support is there for family and work?",
    ],
  },
  {
    id: "ra",
    label: "Rheumatoid arthritis",
    short: "rheumatoid arthritis",
    subtitle: "First-year care goals, flare comfort, and symptom logs",
    prompts: [
      "How is RA usually treated in the first year?",
      "What lifestyle changes tend to help with flares?",
      "How do I track symptoms between appointments?",
    ],
  },
  {
    id: "htn",
    label: "Hypertension",
    short: "high blood pressure",
    subtitle: "Reading cuff numbers, accurate home checks, and daily habits",
    prompts: [
      "What do the top and bottom blood pressure numbers mean?",
      "How do I take an accurate blood pressure reading at home?",
      "What lifestyle steps help lower blood pressure?",
    ],
  },
  {
    id: "ckd",
    label: "Chronic kidney disease",
    short: "chronic kidney disease",
    subtitle: "Making sense of eGFR, urine albumin, and kidney-safe habits",
    prompts: [
      "What do eGFR and urine albumin numbers tell my care team?",
      "Which over-the-counter medicines should I ask about first?",
      "How should I prepare for my nephrology appointment?",
    ],
  },
  {
    id: "navigation",
    label: "Care & insurance",
    short: "care and insurance navigation",
    subtitle: "Appointment prep, costs, prior authorization, and lab portals",
    prompts: [
      "What is the difference between a deductible, copay, and coinsurance?",
      "How does prior authorization work if a scan or medicine needs approval?",
      "How can I ask for a second opinion without offending my doctor?",
    ],
  },
];

export const KNOWLEDGE_DOCS: KnowledgeDoc[] = [
  // Type 2 Diabetes
  {
    id: "t2d-basics",
    source: "MedlinePlus",
    title: "Type 2 diabetes basics",
    scenarios: ["t2d"],
    summary:
      "How insulin resistance leads to higher blood sugar and how care teams partner with you.",
    content:
      "Type 2 diabetes is a common, manageable condition where the body does not use insulin effectively, causing blood sugar (glucose) to stay higher over time. Care plans are personalized with a primary care clinician or endocrinologist and typically combine food patterns, regular movement, home or lab monitoring, and sometimes medication. Early steps focus on learning your patterns rather than aiming for perfection overnight.",
    tags: ["diabetes", "insulin", "glucose", "blood sugar", "care team", "diagnosis"],
  },
  {
    id: "t2d-a1c-basics",
    source: "NIDDK",
    title: "Understanding your A1C test",
    scenarios: ["t2d"],
    summary:
      "What the 3-month average blood sugar test measures and why targets are individualized.",
    content:
      "The hemoglobin A1C test estimates your average blood sugar level over the past 2 to 3 months by measuring glucose attached to red blood cells. Unlike a single fingerstick reading, A1C shows the bigger trend. Many adults aim for an A1C target set individually with their clinician—often around 7% or tailored higher or lower depending on age, other conditions, and daily safety. Ask your care team what your personal A1C goal is and how often they want to recheck it.",
    tags: ["a1c", "hemoglobin", "average", "test", "number", "target", "lab", "result"],
  },
  {
    id: "t2d-home-monitoring",
    source: "CDC",
    title: "Tracking blood sugar at home",
    scenarios: ["t2d"],
    summary:
      "Simple ways to start checking blood sugar with a meter or CGM and what notes help your clinician.",
    content:
      "Home blood sugar tracking uses either a fingerstick blood glucose meter or a continuous glucose monitor (CGM). Your care team will tell you whether to check at specific times—such as first thing in the morning (fasting) or 2 hours after a meal. Writing down the number alongside what you ate, physical activity, or stress helps your clinician spot patterns without guessing. Ask your clinic or pharmacist to walk through your meter setup with you.",
    tags: ["tracking", "monitor", "meter", "cgm", "fingerstick", "home", "fasting", "log"],
  },
  {
    id: "t2d-annual-checks",
    source: "NIDDK",
    title: "First-year checkups & diabetes care team",
    scenarios: ["t2d"],
    summary: "Routine eye, foot, kidney, and dental checkups plus diabetes education referrals.",
    content:
      "Beyond routine A1C checks, a first-year type 2 diabetes plan commonly includes a dilated eye exam, a foot check, urine and blood kidney checks, blood pressure monitoring, and a referral to a Certified Diabetes Care and Education Specialist (CDCES) or registered dietitian. Ask your primary clinic which preventive screenings are due this year and whether a diabetes education class is covered by your plan.",
    tags: [
      "eye",
      "foot",
      "dietitian",
      "education",
      "screenings",
      "first year",
      "questions",
      "doctor",
    ],
  },

  // Early-Stage Breast Cancer
  {
    id: "breast-pathology-markers",
    source: "NCI",
    title: "Understanding breast biopsy & receptor markers",
    scenarios: ["breast"],
    summary: "Plain-language guide to hormone receptors (ER/PR), HER2 status, and staging terms.",
    content:
      "After a breast biopsy, a pathology report describes the cell type, grade (how fast cells appear to grow), and receptor status: estrogen receptor (ER), progesterone receptor (PR), and HER2 protein. These markers are not a measure of blame or anything you caused; they simply tell your oncology team which targeted or hormone-blocking options could work best. It is normal to ask your team to translate the pathology report line by line.",
    tags: ["pathology", "biopsy", "er", "pr", "her2", "receptors", "stage", "grade", "markers"],
  },
  {
    id: "breast-treatment-paths",
    source: "NCI",
    title: "Common early-stage breast cancer pathways",
    scenarios: ["breast"],
    summary: "High-level overview of local therapy (surgery/radiation) and systemic therapy.",
    content:
      "Early-stage breast cancer care typically combines local treatments—surgery (lumpectomy or mastectomy) and sometimes radiation—with systemic therapies that travel through the body, such as hormone therapy, targeted therapy, or chemotherapy, depending on receptor markers and lymph node findings. Sometimes medicine is given before surgery (neoadjuvant) and sometimes after (adjuvant). Your multidisciplinary team will explain why a particular sequence fits your pathology.",
    tags: [
      "treatment",
      "paths",
      "surgery",
      "lumpectomy",
      "mastectomy",
      "radiation",
      "chemotherapy",
      "hormone",
    ],
  },
  {
    id: "breast-surgery-prep",
    source: "NCI",
    title: "Preparing for a surgical consultation",
    scenarios: ["breast"],
    summary:
      "Questions to compare lumpectomy vs. mastectomy, lymph node checks, recovery, and reconstruction.",
    content:
      "Before meeting a breast surgeon, it helps to bring someone to take notes and write down your top priorities. Common navigation topics include whether breast-conserving surgery (lumpectomy) or mastectomy is an option, whether a sentinel lymph node biopsy is planned, expected recovery time, and whether you want to meet a reconstructive plastic surgeon before deciding. You are always allowed to ask how much time you have to decide.",
    tags: [
      "surgery",
      "consultation",
      "prepare",
      "lumpectomy",
      "mastectomy",
      "reconstruction",
      "sentinel",
    ],
  },
  {
    id: "breast-support-navigation",
    source: "NCI",
    title: "Support for family, work & oncology navigation",
    scenarios: ["breast"],
    summary:
      "Connecting with oncology social workers, patient navigators, FMLA paperwork, and caregiver resources.",
    content:
      "Most cancer centers offer oncology patient navigators and licensed social workers at no extra charge. They can help coordinate appointments, explain workplace leave options like FMLA or short-term disability, connect you with transportation or financial grants, and share age-appropriate ways to talk with children or family. Asking for a social work or navigator referral at your first visit is completely routine.",
    tags: ["support", "family", "work", "fmla", "leave", "social worker", "navigator", "caregiver"],
  },

  // Rheumatoid Arthritis
  {
    id: "ra-first-year-dmards",
    source: "MedlinePlus",
    title: "Rheumatoid arthritis treatment in the first year",
    scenarios: ["ra"],
    summary:
      "How rheumatologists aim to calm joint inflammation early using DMARDs and short-term bridges.",
    content:
      "Rheumatoid arthritis (RA) is an autoimmune condition where the immune system causes inflammation in the lining of the joints. In the first year, rheumatologists focus on protecting joints early using disease-modifying antirheumatic drugs (DMARDs), sometimes paired briefly with short-term anti-inflammatory bridges while a DMARD takes several weeks to build effect. Regular lab monitoring helps your team check safety and response over time.",
    tags: [
      "ra",
      "rheumatoid",
      "first year",
      "dmard",
      "biologic",
      "inflammation",
      "rheumatologist",
      "treated",
    ],
  },
  {
    id: "ra-flare-lifestyle",
    source: "CDC",
    title: "Daily habits & managing RA flares",
    scenarios: ["ra"],
    summary: "Gentle pacing, heat or cold comfort, low-impact movement, and rest during flares.",
    content:
      "During an RA flare—when joints feel hotter, more swollen, or stiffer—pacing daily tasks and protecting sore joints helps prevent extra strain. Many people alternate warm showers or heating pads to ease morning stiffness with brief cold packs on hot, swollen joints. Outside of flares, low-impact movement like walking, swimming, or physical therapy keeps muscles supporting the joints. Always check with your rheumatology team before starting new supplements or exercises.",
    tags: [
      "flare",
      "flares",
      "lifestyle",
      "heat",
      "cold",
      "exercise",
      "pacing",
      "stiffness",
      "fatigue",
    ],
  },
  {
    id: "ra-symptom-tracking",
    source: "ACR",
    title: "Tracking RA symptoms between visits",
    scenarios: ["ra"],
    summary:
      "What details—morning stiffness duration, swollen joints, and fatigue—help rheumatologists most.",
    content:
      "Because RA symptoms can change week to week, brief notes between visits give your rheumatologist clear evidence. Helpful items to jot down include how many minutes your morning stiffness lasts, which specific joints feel swollen or tender, how fatigue affects daily routines, and photos of visible hand or foot swelling if it comes and goes before your appointment.",
    tags: ["track", "symptoms", "morning stiffness", "swelling", "appointments", "log", "photos"],
  },

  // Hypertension
  {
    id: "htn-numbers-basics",
    source: "NHLBI",
    title: "Understanding systolic & diastolic blood pressure",
    scenarios: ["htn"],
    summary: "What the top and bottom numbers measure and why repeated readings matter.",
    content:
      "A blood pressure reading has two numbers written like 128/82 mm Hg. The top number (systolic) measures pressure when the heart beats, and the bottom number (diastolic) measures pressure when the heart rests between beats. One high reading—especially when stressed, rushing, or in pain—does not tell the whole story; clinicians look at averages across multiple calm readings over time.",
    tags: ["blood pressure", "systolic", "diastolic", "numbers", "top", "bottom", "hypertension"],
  },
  {
    id: "htn-home-cuff",
    source: "CDC",
    title: "Taking an accurate home blood pressure reading",
    scenarios: ["htn"],
    summary: "Step-by-step cuff positioning, rest time, and logging tips for clinic visits.",
    content:
      "For an accurate home check, use a validated upper-arm cuff that fits your arm circumference—wrist cuffs are often less consistent. Rest quietly for 5 minutes beforehand, avoid caffeine or exercise for 30 minutes prior, sit with feet flat on the floor and back supported, and rest your cuffed arm on a table at heart level. Take two readings 1 minute apart and log the numbers to bring to your clinician.",
    tags: ["home", "cuff", "monitor", "accurate", "reading", "arm", "log"],
  },
  {
    id: "htn-lifestyle-meds",
    source: "NHLBI",
    title: "Daily habits & blood pressure care questions",
    scenarios: ["htn"],
    summary:
      "Sodium awareness, DASH-style meals, sleep, movement, and partnering on medication checks.",
    content:
      "Common lifestyle foundations for blood pressure include reducing hidden sodium in packaged foods, adding potassium-rich vegetables and fruits if safe for your kidneys, brisk walking most days, prioritizing sleep, and limiting alcohol. If your clinician recommends blood pressure medicine, ask what side effects to watch for, what time of day to take it, and when your next follow-up check should be.",
    tags: ["lifestyle", "sodium", "salt", "dash", "exercise", "medication", "lower"],
  },

  // Chronic Kidney Disease
  {
    id: "ckd-egfr-acr",
    source: "NIDDK",
    title: "Understanding eGFR & urine albumin (ACR)",
    scenarios: ["ckd"],
    summary: "How the two key kidney lab tests work together to track filtering and protection.",
    content:
      "Clinicians evaluate kidney health using two main tests: eGFR (estimated glomerular filtration rate, from a blood test) which estimates how well kidneys filter blood, and uACR (urine albumin-to-creatinine ratio) which checks whether small amounts of protein are passing into urine. Viewing both trends over time—not just a single lab day—helps your care team protect kidney function early.",
    tags: ["egfr", "gfr", "albumin", "acr", "urine", "kidney", "labs", "creatinine"],
  },
  {
    id: "ckd-daily-habits",
    source: "NIDDK",
    title: "Kidney-safe daily habits & OTC medicine checks",
    scenarios: ["ckd"],
    summary:
      "Why checking NSAIDs, supplements, blood pressure, and hydration with your team matters.",
    content:
      "With chronic kidney disease, everyday over-the-counter pain relievers—especially NSAIDs like ibuprofen or naproxen—and certain herbal supplements can strain the kidneys. Always ask your clinician or pharmacist before taking new OTC pain medicines, cold remedies, or contrast dyes for imaging. Keeping blood pressure and blood sugar in your target range is one of the strongest ways to protect remaining kidney function.",
    tags: ["otc", "nsaids", "ibuprofen", "naproxen", "supplements", "habits", "medicines", "safe"],
  },
  {
    id: "ckd-visit-prep",
    source: "NKF",
    title: "Preparing for a nephrology appointment",
    scenarios: ["ckd"],
    summary:
      "Bringing med lists, trend labs, and asking about dietitian support or blood pressure targets.",
    content:
      "Before seeing a kidney specialist (nephrologist), bring an updated list of all prescriptions, OTC pills, and vitamins, along with recent blood pressure logs if you check at home. Helpful questions include what stage your kidney function reflects, whether you need any food adjustments tailored to your labs (not everyone needs the same limits), and whether a renal dietitian referral is available.",
    tags: ["nephrology", "nephrologist", "prepare", "appointment", "dietitian", "stage"],
  },

  // Care & Insurance Navigation
  {
    id: "nav-specialist-prep",
    source: "MedlinePlus",
    title: "Preparing for a specialist visit",
    scenarios: ["navigation", "t2d", "breast", "ra", "htn", "ckd"],
    summary:
      "Simple checklist: top 3 questions, med list, symptom timeline, records, and a note-taker.",
    content:
      "Specialist appointments move quickly. Before going, write down your top 3 questions so they get answered first, bring a complete list of medicines and dosages (or snap photos of the bottles), jot down symptom dates, confirm your imaging or lab records arrived, and consider bringing a trusted person—or asking if you can record audio on your phone—so you do not have to memorize everything under stress.",
    tags: ["prepare", "specialist", "visit", "questions", "doctor", "notes", "appointment"],
  },
  {
    id: "nav-costs-insurance",
    source: "CMS",
    title: "Understanding deductibles, copays & coinsurance",
    scenarios: ["navigation", "t2d", "breast", "ra", "htn", "ckd"],
    summary:
      "Clear breakdown of common health plan terms and how to request a good-faith cost estimate.",
    content:
      "In U.S. health plans, a deductible is what you pay before the plan begins sharing costs; a copay is a fixed dollar fee for a visit or prescription; coinsurance is a percentage of the bill you share after meeting the deductible; and the out-of-pocket maximum is the yearly cap on covered in-network costs. You can ask any clinic's financial counselor for a written cost estimate, check in-network status, or ask about hospital financial assistance.",
    tags: ["deductible", "copay", "coinsurance", "cost", "costs", "insurance", "bill", "estimate"],
  },
  {
    id: "nav-prior-auth",
    source: "CMS",
    title: "How prior authorization & appeals work",
    scenarios: ["navigation", "breast", "ra", "t2d", "ckd"],
    summary:
      "What to do when an insurer requires approval before a scan, specialist drug, or procedure.",
    content:
      "Prior authorization means your health insurer asks your clinic to submit clinical notes showing why a specific scan, test, or specialty medication is needed before agreeing to cover it. This can take several business days. If a request is delayed or denied, ask your clinic's nurse or prior-authorization coordinator whether they have submitted supporting chart notes or requested a peer-to-peer review, and ask if there is a safe interim plan while waiting.",
    tags: ["prior authorization", "approval", "denied", "appeal", "insurance", "scan", "specialty"],
  },
  {
    id: "nav-lab-portal",
    source: "MedlinePlus",
    title: "Reading patient portal lab results calmly",
    scenarios: ["navigation", "t2d", "breast", "ra", "htn", "ckd"],
    summary:
      "Why results often appear before your clinician reviews them and what 'out of range' flags mean.",
    content:
      "Under U.S. rules, lab and imaging results often post to your patient portal immediately—sometimes before your doctor has seen them. Reference ranges reflect averages for a broad population, so a small 'H' or 'L' flag does not automatically mean an emergency. Jot down the numbers that caught your eye and message your clinic through the portal to ask how they fit your personal picture.",
    tags: ["portal", "lab", "results", "range", "flag", "read", "note"],
  },
  {
    id: "nav-second-opinion",
    source: "NCI",
    title: "Asking for a second opinion",
    scenarios: ["navigation", "breast", "ra", "ckd"],
    summary: "Why second opinions are normal in U.S. care and how to transfer records smoothly.",
    content:
      "Seeking a second opinion—especially before major surgery or a new long-term therapy—is standard and respected by experienced clinicians. You can tell your doctor simply: 'I want to feel fully confident in my decision, so I am planning a second opinion—could your office help share my pathology slides and imaging?' Check with your insurer beforehand to confirm whether the consulting specialist is in-network.",
    tags: ["second opinion", "records", "transfer", "confident", "specialist", "decide"],
  },
];

export const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    id: "term-a1c",
    term: "Hemoglobin A1C",
    plainDefinition: "A blood test showing your average blood sugar over the last 2–3 months.",
    patterns: ["a1c", "hemoglobin a1c"],
    scenarios: ["t2d"],
  },
  {
    id: "term-cgm",
    term: "CGM (Continuous Glucose Monitor)",
    plainDefinition:
      "A small wearable sensor that tracks glucose levels day and night without frequent fingersticks.",
    patterns: ["cgm", "continuous glucose monitor"],
    scenarios: ["t2d"],
  },
  {
    id: "term-receptors",
    term: "ER / PR / HER2",
    plainDefinition:
      "Markers on breast tissue cells that tell your oncology team whether hormone or targeted therapies can help.",
    patterns: ["er", "pr", "her2", "receptor"],
    scenarios: ["breast"],
  },
  {
    id: "term-adjuvant",
    term: "Neoadjuvant / Adjuvant",
    plainDefinition:
      "Neoadjuvant therapy is given before surgery; adjuvant therapy is given after surgery to lower return risk.",
    patterns: ["neoadjuvant", "adjuvant"],
    scenarios: ["breast"],
  },
  {
    id: "term-dmard",
    term: "DMARD",
    plainDefinition:
      "Disease-modifying antirheumatic drug—medicines aimed at calming the immune inflammation behind RA, not just masking pain.",
    patterns: ["dmard", "disease-modifying"],
    scenarios: ["ra"],
  },
  {
    id: "term-flare",
    term: "Flare",
    plainDefinition:
      "A temporary period when joint swelling, warmth, fatigue, or stiffness increases.",
    patterns: ["flare", "flares"],
    scenarios: ["ra"],
  },
  {
    id: "term-systolic",
    term: "Systolic & Diastolic",
    plainDefinition:
      "Systolic (top number) is pressure during a heartbeat; diastolic (bottom number) is pressure when the heart rests.",
    patterns: ["systolic", "diastolic"],
    scenarios: ["htn"],
  },
  {
    id: "term-egfr",
    term: "eGFR",
    plainDefinition:
      "An estimate of how well your kidneys filter waste from blood, calculated from a routine creatinine blood test.",
    patterns: ["egfr", "glomerular"],
    scenarios: ["ckd"],
  },
  {
    id: "term-uacr",
    term: "Urine Albumin (uACR)",
    plainDefinition:
      "A urine test checking for tiny amounts of protein, an early signal of kidney stress.",
    patterns: ["uacr", "albumin"],
    scenarios: ["ckd"],
  },
  {
    id: "term-prior-auth",
    term: "Prior Authorization",
    plainDefinition:
      "Advance approval your health plan sometimes requires from your clinic before covering a test or medicine.",
    patterns: ["prior authorization"],
    scenarios: ["navigation", "breast", "ra", "t2d", "ckd"],
  },
  {
    id: "term-coinsurance",
    term: "Deductible vs. Coinsurance",
    plainDefinition:
      "A deductible is what you pay before plan sharing starts; coinsurance is your percentage share afterward.",
    patterns: ["deductible", "coinsurance", "copay"],
    scenarios: ["navigation"],
  },
];
