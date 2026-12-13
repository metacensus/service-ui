import type { Prop } from "../../../../types/Prop";
import { Prop_Type } from "@metacensus/library-api";

export const questionOf = (props: readonly Prop[]): Prop | undefined =>
  props.find((p) => p.type === Prop_Type.TopicQuestion);
