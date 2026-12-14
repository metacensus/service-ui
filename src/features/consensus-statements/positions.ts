import { Prop_Type, Vote_Position } from "@metacensus/library-api";
import type { ChoiceCards, Chip } from "@metacensus/library-ui";
import type { ComponentProps } from "react";
import type { Prop } from "../../../types/Prop";

/** A position a voter takes; `Unspecified` is the wire's zero value, never cast. */
export type Position = Exclude<Vote_Position, Vote_Position.Unspecified>;

type Choice = ComponentProps<typeof ChoiceCards<Position>>["options"][number] & {
  chip: NonNullable<ComponentProps<typeof Chip>["family"]>;
};

export const POSITIONS = [
  {
    value: Vote_Position.For,
    label: "For",
    description: "The evidence supports the statement.",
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
