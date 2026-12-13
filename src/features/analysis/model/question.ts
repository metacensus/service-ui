import type { Prop } from "../../../../types/Prop";
import { Prop_Type } from "@metacensus/library-api";

/** The topic's question: the first prop of type TopicQuestion, if any. */
export const questionOf = (props: readonly Prop[]): Prop | undefined =>
  props.find((p) => p.type === Prop_Type.TopicQuestion);
