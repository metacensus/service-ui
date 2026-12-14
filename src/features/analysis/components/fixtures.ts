import type { PdfAnchor } from "@metacensus/library-ui/pdf";
import {
  criteriaInOrder,
  type EvidenceGrade,
  type QuestionCriteria,
  type QuestionData,
  type ReviewQuestion,
} from "../model/review";

// Test data only: no page reads it.

export const question: ReviewQuestion = {
  questionId: "evq:1",
  text: "Does CYP2C19 genotype change clopidogrel response?",
  paperIds: ["papr:1", "papr:2"],
};

const levels = [
  { value: "low", label: "Low" },
  { value: "high", label: "High" },
];

export const criteria: QuestionCriteria = {
  questionId: "evq:1",
  priors: [
    { criterionId: "crit:bias", text: "Risk of selection bias", options: levels },
    { criterionId: "crit:size", text: "Sample size adequate", options: levels },
  ],
  subQuestion: {
    criterionId: "crit:own",
    text: "Does the paper report a changed response?",
    options: [
      { value: "yes", label: "Yes" },
      { value: "no", label: "No" },
    ],
  },
};

export const ordered = criteriaInOrder(criteria);

export const grades: EvidenceGrade[] = [
  { gradeId: "grade:strong", label: "Strong", description: "Consistent results from well-designed studies." },
  { gradeId: "grade:weak", label: "Weak", description: "Few or inconsistent studies." },
];

const anchor: PdfAnchor = {
  "@context": "http://www.w3.org/ns/anno.jsonld",
  type: "Annotation",
  target: {
    source: { sha256: "abc" },
    selector: [
      { type: "PdfQuadSelector", quads: [{ page: 1, points: [10, 10, 90, 10, 90, 20, 10, 20] }] },
      { type: "TextQuoteSelector", exact: "40 patients" },
    ],
  },
};

export const data: QuestionData = {
  elements: [
    {
      elementId: "pelm:genotyped",
      type: "Number",
      name: "patients_genotyped",
      label: "Patients genotyped",
      placeholder: "",
      required: true,
      options: [],
    },
  ],
  values: [{ elementId: "pelm:genotyped", values: ["40"], evidence: [anchor] }],
};
