import { Prop_Type, Vote_Position } from "@metacensus/library-api";
import type { ChoiceCards, Chip } from "@metacensus/library-ui";
import type { ComponentProps } from "react";
import type { Prop } from "../../../types/Prop";

/** A position a voter takes; `Unspecified` is the wire's zero value, never cast. */
export type Position = Exclude<Vote_Position, Vote_Position.Unspecified>;

type Choice = ComponentProps<typeof ChoiceCards<Position>>["options"][number] & {
  chip: NonNullable<ComponentProps<typeof Chip>["family"]>;
};

/** What a vote is on, in the words the dialog uses for each kind of prop; any other type reads as a statement. */
export const voteSubject = (type: Prop_Type | undefined) => {
  switch (type) {
    case Prop_Type.PaperScreen:
      return {
        title: "Vote on the screening",
        noun: "the screening",
        supports: "The paper passes the screening.",
      };
    case Prop_Type.PaperEligible:
      return {
        title: "Vote on the eligibility",
        noun: "the eligibility assessment",
        supports: "The paper passes the eligibility assessment.",
      };
    default:
      return {
        title: "Vote on the statement",
        noun: "the statement",
        supports: "The evidence supports the statement.",
      };
  }
};

export const POSITIONS = [
  {
    value: Vote_Position.For,
    label: "For",
    description: voteSubject(undefined).supports,
    tone: "positive",
    chip: "blue",
  },
  {
    value: Vote_Position.Against,
    label: "Against",
    description: "The evidence does not support it as written.",
    tone: "problem",
    chip: "red",
  },
  {
    value: Vote_Position.Abstain,
    label: "Abstain",
    description: "You cannot say, and your vote should not count either way.",
    tone: "neutral",
    chip: "grey",
  },
] as const satisfies readonly Choice[];

/** The positions as a voter on this kind of prop reads them. */
export const positionsFor = (type: Prop_Type | undefined) =>
  POSITIONS.map((choice) =>
    choice.value === Vote_Position.For
      ? { ...choice, description: voteSubject(type).supports }
      : choice
  );

export const positionOf = (position: Vote_Position) =>
  POSITIONS.find((choice) => choice.value === position);

export const statementsOf = (props: readonly Prop[]) =>
  props
    .filter((prop) => prop.type === Prop_Type.Statement)
    .sort(
      (a, b) =>
        new Date(b.recorded ?? 0).getTime() - new Date(a.recorded ?? 0).getTime()
    );

/** One prop's votes out of a topic's. */
export const votesOfProp = <T extends { propId: string }>(votes: readonly T[], propId: string) =>
  votes.filter((vote) => vote.propId === propId);
