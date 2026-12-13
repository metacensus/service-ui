import { Prop_Type, type PropRecord } from "@metacensus/library-api";

/** A topic's question: its newest `TopicQuestion` prop's description. */
export function topicQuestion(props: PropRecord[]): string | undefined {
  return props
    .filter((prop) => prop.type === Prop_Type.TopicQuestion)
    .reduce<PropRecord | undefined>(
      (newest, prop) => (!newest || (prop.recorded ?? "") > (newest.recorded ?? "") ? prop : newest),
      undefined
    )?.description;
}
