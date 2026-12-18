import { Analysis_Status, type Analysis } from "@metacensus/library-api";

/** A run's block where it started, or the reference where it ended. */
export type RunEntry = { from: "run"; analysis: Analysis } | { from: "ended"; analysis: Analysis };

/** A server's observation in ms; an unset one is later than any. */
const ms = (time: string | undefined) => (time === undefined ? Infinity : Date.parse(time));

/** The index of the first message recorded later than `time`, so a message at
 *  the same instant comes first; the end of the thread when none is, or when
 *  `time` is unset. */
export const placeAt = (messages: readonly { recorded?: string }[], time: string | undefined): number => {
  const later = messages.findIndex((message) => message.recorded !== undefined && ms(message.recorded) > ms(time));
  return later === -1 ? messages.length : later;
};

/** Whether a run's end lands elsewhere in the thread than its start. A finished
 *  analysis is never written again, so its `recorded` is when it ended. */
export const endsApart = (messages: readonly { recorded?: string }[], analysis: Analysis): boolean =>
  analysis.status !== Analysis_Status.Running && analysis.started !== undefined && placeAt(messages, analysis.recorded) !== placeAt(messages, analysis.started);

/** The runs' entries among `messages`, oldest first: slot `i` holds what goes
 *  before `messages[i]`, and the last slot what follows them all. Each slot
 *  orders its entries by time, then analysis id. */
export function placed(messages: readonly { recorded?: string }[], runs: readonly Analysis[]): RunEntry[][] {
  const marks = runs.flatMap((analysis) => [
    { entry: { from: "run", analysis } satisfies RunEntry, time: analysis.started },
    ...(endsApart(messages, analysis) ? [{ entry: { from: "ended", analysis } satisfies RunEntry, time: analysis.recorded }] : []),
  ]);
  marks.sort((a, b) => ms(a.time) - ms(b.time) || a.entry.analysis.id.localeCompare(b.entry.analysis.id));
  const slots: RunEntry[][] = Array.from({ length: messages.length + 1 }, () => []);
  for (const { entry, time } of marks) slots[placeAt(messages, time)]!.push(entry);
  return slots;
}
