import { describe, expect, it } from "vitest";

import { draftKey, isDraft } from "./ids";
import {
  addElement,
  addOption,
  addSection,
  copyProtocol,
  move,
  moveElement,
  moveSection,
  newProtocol,
  problems,
  ProtocolElement_Type,
  relabel,
  removeElement,
  removeSection,
  relabelOption,
  retitleSection,
  retype,
  toSections,
  updateElement,
  type Protocol,
} from "./protocol";

/** A saved protocol: two sections, the first with two elements. */
const saved: Protocol = {
  id: "prtc:0192a642-817d-7a3e-a282-d7a282ebd480",
  topicId: "topc:0192a642-817d-7a3e-a282-d7a282ebd481",
  sections: [
    {
      sectionId: "psec:0192a642-817d-7a3e-a282-d7a282ebd482",
      title: "Population",
      elements: [
        {
          elementId: "pelm:0192a642-817d-7a3e-a282-d7a282ebd483",
          type: ProtocolElement_Type.Number,
          name: "participants",
          label: "Participants",
          placeholder: "",
          required: true,
          options: [],
        },
        {
          elementId: "pelm:0192a642-817d-7a3e-a282-d7a282ebd484",
          type: ProtocolElement_Type.Radio,
          name: "design",
          label: "Design",
          placeholder: "",
          required: false,
          options: [
            { value: "randomized", label: "Randomized" },
            { value: "observational", label: "Observational" },
          ],
        },
      ],
    },
    {
      sectionId: "psec:0192a642-817d-7a3e-a282-d7a282ebd485",
      title: "Outcome",
      elements: [],
    },
  ],
};

const [population, outcome] = saved.sections;
const [participants, design] = population.elements;
const sectionIds = (p: Protocol) => p.sections.map((s) => s.sectionId);
const elementIds = (p: Protocol) =>
  p.sections.flatMap((s) => s.elements.map((e) => e.elementId));

describe("draftKey", () => {
  it("is a draft, fresh each time", () => {
    const a = draftKey();
    expect(isDraft(a)).toBe(true);
    expect(draftKey()).not.toBe(a);
    expect(isDraft(population.sectionId)).toBe(false);
  });
});

describe("move", () => {
  it("moves an item by its offset and leaves the list unchanged past either end", () => {
    expect(move(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(move(["a", "b", "c"], 2, -2)).toEqual(["c", "a", "b"]);
    expect(move(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(move(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
  });
});

describe("an edit", () => {
  it("reorders sections and elements by list order alone, keeping their ids", () => {
    const moved = moveSection(saved, outcome.sectionId, -1);
    expect(sectionIds(moved)).toEqual([outcome.sectionId, population.sectionId]);

    const swapped = moveElement(saved, population.sectionId, design.elementId, -1);
    expect(elementIds(swapped)).toEqual([design.elementId, participants.elementId]);
    expect(swapped.sections[0].elements[0]).toBe(design);
  });

  it("keeps every id it read, and gives only what it adds a draft key", () => {
    let edited = retitleSection(saved, population.sectionId, "Participants");
    edited = updateElement(edited, population.sectionId, participants.elementId, (e) =>
      relabel(e, "Enrolled")
    );
    edited = addSection(edited);
    edited = addElement(edited, outcome.sectionId, ProtocolElement_Type.Checkbox);

    expect(edited.id).toBe(saved.id);
    expect(sectionIds(edited).slice(0, 2)).toEqual(sectionIds(saved));
    expect(elementIds(edited).slice(0, 2)).toEqual(elementIds(saved));
    expect(isDraft(edited.sections[2].sectionId)).toBe(true);
    const added = edited.sections[1].elements[0];
    expect(isDraft(added.elementId)).toBe(true);
    expect(added.options).toEqual([{ value: "", label: "" }]);
    expect(saved.sections[0].title).toBe("Population");
  });

  it("removes a section or an element and nothing else", () => {
    expect(sectionIds(removeSection(saved, population.sectionId))).toEqual([
      outcome.sectionId,
    ]);
    expect(
      elementIds(removeElement(saved, population.sectionId, participants.elementId))
    ).toEqual([design.elementId]);
  });
});

describe("an element's edits", () => {
  it("derive its name from its label until the name is its own", () => {
    const blank = { ...participants, name: "", label: "" };
    expect(relabel(blank, "Mean age").name).toBe("mean_age");
    expect(relabel({ ...blank, name: "age" }, "Mean age").name).toBe("age");
    expect(relabel(participants, "Participants enrolled").name).toBe(
      "participants_enrolled"
    );
  });

  it("keep options only for Radio and Checkbox", () => {
    expect(retype(design, ProtocolElement_Type.Checkbox).options).toEqual(design.options);
    expect(retype(design, ProtocolElement_Type.Text).options).toEqual([]);
    expect(retype(participants, ProtocolElement_Type.Radio).options).toHaveLength(1);
  });

  it("derive an option's value from its label the same way", () => {
    const opened = addOption(design);
    expect(relabelOption(opened, 2, "Case report").options[2]).toEqual({
      value: "case_report",
      label: "Case report",
    });
  });
});

describe("copyProtocol", () => {
  it("copies another topic's protocol for this topic as a draft", () => {
    const copy = copyProtocol(saved, "topc:0192a642-817d-7a3e-a282-d7a282ebd4ff");

    expect(copy.topicId).toBe("topc:0192a642-817d-7a3e-a282-d7a282ebd4ff");
    expect(copy.id).toBe("");
    for (const id of [...sectionIds(copy), ...elementIds(copy)]) expect(isDraft(id)).toBe(true);

    const strip = (p: Protocol) =>
      p.sections.map(({ sectionId: _, elements, ...s }) => ({
        ...s,
        elements: elements.map(({ elementId: __, ...e }) => e),
      }));
    expect(strip(copy)).toEqual(strip(saved));
    expect(copy.sections[0].elements[1].options).not.toBe(design.options);
  });
});

describe("toSections", () => {
  it("posts the ids it read, and an empty id for each section and element added", () => {
    let edited = addSection(saved);
    edited = addElement(edited, population.sectionId);
    const posted = toSections(edited);

    expect(posted.map((s) => s.sectionId)).toEqual([...sectionIds(saved), ""]);
    expect(posted[0].elements.map((e) => e.elementId)).toEqual([
      participants.elementId,
      design.elementId,
      "",
    ]);
  });

  it("keeps an element's id when it moves to another section", () => {
    const moved: Protocol = {
      ...saved,
      sections: [
        { ...population, elements: [participants] },
        { ...outcome, elements: [design] },
      ],
    };
    expect(toSections(moved)[1].elements[0].elementId).toBe(design.elementId);
  });

  it("posts a new protocol with no ids at all", () => {
    const posted = toSections(copyProtocol(saved, saved.topicId));
    expect([
      ...posted.map((s) => s.sectionId),
      ...posted.flatMap((s) => s.elements.map((e) => e.elementId)),
    ]).toEqual(["", "", "", ""]);
  });
});

describe("problems", () => {
  it("passes a complete protocol", () => {
    const complete = addElement(saved, outcome.sectionId);
    const done = updateElement(
      complete,
      outcome.sectionId,
      complete.sections[1].elements[0].elementId,
      (e) => relabel(e, "Effect size")
    );
    expect(problems(done)).toEqual([]);
  });

  it("names what a new protocol lacks, in reading order", () => {
    const fresh = newProtocol(saved.topicId);
    const draft = addElement(fresh, fresh.sections[0].sectionId, ProtocolElement_Type.Radio);
    expect(problems(draft)).toEqual([
      "Section 1 needs a title.",
      "Section 1, element 1 needs a label.",
      "Section 1, element 1 needs a name.",
      "Section 1, element 1, option 1 needs a label and a value.",
    ]);
    expect(problems({ ...saved, sections: [] })).toEqual(["Add a section."]);
  });

  it("refuses a repeated name", () => {
    const twice = updateElement(saved, population.sectionId, design.elementId, (e) => ({
      ...e,
      name: "participants",
    }));
    expect(problems(twice)).toContain(
      'Section 1, element 2 repeats the name "participants".'
    );
  });
});
