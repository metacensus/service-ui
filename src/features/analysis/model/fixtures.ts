import {
  MethodologyCriterion_Reason,
  MethodologyGroup_Scope,
  ProtocolElement_Type,
  type Methodology,
  type MethodologyCriterion,
} from "@metacensus/library-api";
import type { PdfAnchor } from "@metacensus/library-ui/pdf";
import { paperCriteria, type QuestionData, type WalkQuestion } from "./review";

export const question: WalkQuestion = {
  id: "evq:1",
  text: "Does CYP2C19 genotype change clopidogrel response?",
  paperIds: ["papr:1", "papr:2"],
  methodologyId: "mthd:1",
};

const criterion = (
  criterionId: string,
  label: string,
  prompt: string,
  scaleId: string,
  more: Partial<MethodologyCriterion> = {},
): MethodologyCriterion => ({
  criterionId,
  name: criterionId.slice(5),
  label,
  prompt,
  source: "",
  subgroup: "",
  scaleId,
  required: false,
  reason: MethodologyCriterion_Reason.Omitted,
  guidance: "",
  ...more,
});

/** Two `Paper` groups, the second's criterion required with a required reason;
 *  one `Question` group; a grade whose reason is required. */
export const methodology: Methodology = {
  id: "mthd:1",
  name: "Evidence review",
  version: "1",
  sourceUrl: "",
  unit: "major finding",
  strengthScaleId: "",
  scales: [
    {
      scaleId: "scal:level",
      name: "level",
      options: [
        { value: "low", label: "Low", definition: "", notApplicable: false },
        { value: "high", label: "High", definition: "", notApplicable: false },
        { value: "na", label: "Not applicable", definition: "", notApplicable: true },
      ],
    },
    {
      scaleId: "scal:yesno",
      name: "yesno",
      options: [
        { value: "yes", label: "Yes", definition: "", notApplicable: false },
        { value: "no", label: "No", definition: "", notApplicable: false },
      ],
    },
    {
      scaleId: "scal:grade",
      name: "grade",
      options: [
        { value: "strong", label: "Strong", definition: "Consistent results from well-designed studies.", notApplicable: false },
        { value: "weak", label: "Weak", definition: "Few or inconsistent studies.", notApplicable: false },
      ],
    },
  ],
  groups: [
    {
      groupId: "mgrp:bias",
      title: "Risk of bias",
      scope: MethodologyGroup_Scope.Paper,
      source: "",
      criteria: [
        criterion("crit:bias", "Selection bias", "Risk of selection bias", "scal:level", {
          subgroup: "Selection",
          guidance: "Judge how the patients were chosen.",
        }),
        criterion("crit:size", "Sample size", "Sample size adequate", "scal:level"),
      ],
    },
    {
      groupId: "mgrp:finding",
      title: "The finding",
      scope: MethodologyGroup_Scope.Paper,
      source: "",
      criteria: [
        criterion("crit:own", "Changed response", "Does the paper report a changed response?", "scal:yesno", {
          required: true,
          reason: MethodologyCriterion_Reason.Required,
        }),
      ],
    },
    {
      groupId: "mgrp:across",
      title: "Across the papers",
      scope: MethodologyGroup_Scope.Question,
      source: "",
      criteria: [
        criterion("crit:consistent", "Consistency", "Do the papers agree?", "scal:yesno", {
          required: true,
          subgroup: "Agreement",
        }),
      ],
    },
  ],
  grade: criterion("crit:grade", "Evidence level", "The evidence level", "scal:grade", {
    required: true,
    reason: MethodologyCriterion_Reason.Required,
  }),
};

export const ordered = paperCriteria(methodology);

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
      type: ProtocolElement_Type.Number,
      name: "patients_genotyped",
      label: "Patients genotyped",
      placeholder: "",
      required: true,
      options: [],
    },
  ],
  values: [{ elementId: "pelm:genotyped", values: ["40"], evidence: [anchor] }],
};
