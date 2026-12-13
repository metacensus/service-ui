import { describe, expect, it } from "vitest";

import { newId } from "../data/protocolApi";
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
  renameOption,
  retitleSection,
  retype,
  updateElement,
  type Protocol,
} from "./protocol";

const uuidv7 = "[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const idOf = (kind: string) => new RegExp(`^${kind}:${uuidv7}$`);

/** A saved protocol: two sections, the first with two elements. */
const saved: Protocol = {
  protocolId: "prtc:0192a642-817d-7a3e-a282-d7a282ebd480",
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
            { name: "Randomized", value: "randomized" },
            { name: "Observational", value: "observational" },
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

describe("newId", () => {
  it("mints a UUIDv7 under its kind, fresh each time", () => {
    const a = newId("psec");
    expect(a).toMatch(idOf("psec"));
    expect(newId("psec")).not.toBe(a);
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

  it("keeps every id it read, and gives only what it adds a new one", () => {
    let edited = retitleSection(saved, population.sectionId, "Participants");
    edited = updateElement(edited, population.sectionId, participants.elementId, (e) =>
      relabel(e, "Enrolled")
    );
    edited = addSection(edited);
    edited = addElement(edited, outcome.sectionId, ProtocolElement_Type.Checkbox);

    expect(edited.protocolId).toBe(saved.protocolId);
    expect(sectionIds(edited).slice(0, 2)).toEqual(sectionIds(saved));
    expect(elementIds(edited).slice(0, 2)).toEqual(elementIds(saved));
    expect(edited.sections[2].sectionId).toMatch(idOf("psec"));
    const added = edited.sections[1].elements[0];
    expect(added.elementId).toMatch(idOf("pelm"));
    expect(added.options).toEqual([{ name: "", value: "" }]);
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
    expect(renameOption(opened, 2, "Case report").options[2]).toEqual({
      name: "Case report",
      value: "case_report",
    });
  });
});

describe("copyProtocol", () => {
  it("copies another topic's protocol for this topic under fresh ids", () => {
    const copy = copyProtocol(saved, "topc:0192a642-817d-7a3e-a282-d7a282ebd4ff");

    expect(copy.topicId).toBe("topc:0192a642-817d-7a3e-a282-d7a282ebd4ff");
    expect(copy.protocolId).toMatch(idOf("prtc"));
    expect(copy.protocolId).not.toBe(saved.protocolId);
    for (const id of sectionIds(copy)) expect(id).toMatch(idOf("psec"));
    for (const id of elementIds(copy)) expect(id).toMatch(idOf("pelm"));
    expect(sectionIds(copy)).not.toContain(population.sectionId);
    expect(elementIds(copy)).not.toContain(participants.elementId);

    const strip = (p: Protocol) =>
      p.sections.map(({ sectionId: _, elements, ...s }) => ({
        ...s,
        elements: elements.map(({ elementId: __, ...e }) => e),
      }));
    expect(strip(copy)).toEqual(strip(saved));
    expect(copy.sections[0].elements[1].options).not.toBe(design.options);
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
