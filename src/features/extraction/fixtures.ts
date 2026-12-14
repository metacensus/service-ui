import type { PdfAnchor } from "@metacensus/library-ui/pdf";
import type { Protocol } from "./model";

const element = (elementId: string, rest: Partial<Protocol["sections"][number]["elements"][number]>) => ({
  elementId,
  type: "Text" as const,
  name: elementId,
  label: elementId,
  placeholder: "",
  required: false,
  options: [],
  ...rest,
});

/** A protocol holding each element type once. */
export const protocol: Protocol = {
  protocolId: "prtc:1",
  topicId: "topc:1",
  sections: [
    {
      sectionId: "psec:1",
      title: "Study",
      elements: [
        element("pelm:author", { name: "first_author", label: "First author", placeholder: "Surname", required: true }),
        element("pelm:design", {
          type: "Radio",
          name: "design",
          label: "Study design",
          required: true,
          options: [
            { name: "Randomized controlled trial", value: "rct" },
            { name: "Cohort", value: "cohort" },
          ],
        }),
        element("pelm:notes", { type: "Textarea", name: "notes", label: "Notes" }),
      ],
    },
    {
      sectionId: "psec:2",
      title: "Outcomes",
      elements: [
        element("pelm:genotyped", { type: "Number", name: "patients_genotyped", label: "Patients genotyped", required: true }),
        element("pelm:ended", { type: "Date", name: "enrolment_ended", label: "Enrolment ended" }),
        element("pelm:outcomes", {
          type: "Checkbox",
          name: "outcomes",
          label: "Outcomes reported",
          options: [
            { name: "Response", value: "response" },
            { name: "Toxicity", value: "toxicity" },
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
