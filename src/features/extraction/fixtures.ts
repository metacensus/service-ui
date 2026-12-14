import type { PdfAnchor } from "@metacensus/library-ui/pdf";
import { ProtocolElement_Type, type Protocol, type ProtocolElement } from "@metacensus/library-api";

const element = (elementId: string, rest: Partial<ProtocolElement>) => ({
  elementId,
  type: ProtocolElement_Type.Text,
  name: elementId,
  label: elementId,
  placeholder: "",
  required: false,
  options: [],
  ...rest,
});

/** A protocol holding each element type once. */
export const protocol: Protocol = {
  id: "prtc:1",
  topicId: "topc:1",
  sections: [
    {
      sectionId: "psec:1",
      title: "Study",
      elements: [
        element("pelm:author", { name: "first_author", label: "First author", placeholder: "Surname", required: true }),
        element("pelm:design", {
          type: ProtocolElement_Type.Radio,
          name: "design",
          label: "Study design",
          required: true,
          options: [
            { value: "rct", label: "Randomized controlled trial" },
            { value: "cohort", label: "Cohort" },
          ],
        }),
        element("pelm:notes", { type: ProtocolElement_Type.Textarea, name: "notes", label: "Notes" }),
      ],
    },
    {
      sectionId: "psec:2",
      title: "Outcomes",
      elements: [
        element("pelm:genotyped", { type: ProtocolElement_Type.Number, name: "patients_genotyped", label: "Patients genotyped", required: true }),
        element("pelm:ended", { type: ProtocolElement_Type.Date, name: "enrolment_ended", label: "Enrolment ended" }),
        element("pelm:outcomes", {
          type: ProtocolElement_Type.Checkbox,
          name: "outcomes",
          label: "Outcomes reported",
          options: [
            { value: "response", label: "Response" },
            { value: "toxicity", label: "Toxicity" },
          ],
        }),
      ],
    },
  ],
};

/** A passage selected in the file `abc`, as PdfReader's onSelect gives it. */
export const passage = (exact: string, page = 1): PdfAnchor => ({
  "@context": "http://www.w3.org/ns/anno.jsonld",
  type: "Annotation",
  target: {
    source: { sha256: "abc" },
    selector: [
      { type: "PdfQuadSelector", quads: [{ page, points: [10, 10, 90, 10, 90, 20, 10, 20] }] },
      { type: "TextQuoteSelector", exact },
    ],
  },
});
