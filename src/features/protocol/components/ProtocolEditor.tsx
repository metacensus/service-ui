import { Button, Notice, StatusLine } from "@metacensus/library-ui";
import { useState } from "react";

import { SignPrompt, signedWriteError } from "@/components/shared/SignedWrite";
import { useCanSign } from "@/hooks/useCanSign";
import { useSaveProtocol } from "../data/queries";
import { problems, type Protocol } from "../model/protocol";
import { ProtocolBuilder } from "./ProtocolBuilder";

/** The builder over a draft of `initial`, saved whole as one signed write. */
export function ProtocolEditor({
  topicId,
  initial,
  exists,
  onDone,
}: {
  topicId: string;
  initial: Protocol;
  /** Whether the topic has a protocol already, so a save updates it. */
  exists: boolean;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const save = useSaveProtocol(topicId, exists);
  const canSign = useCanSign();
  const blocking = tried ? problems(draft) : [];

  const status = save.isPending
    ? (["busy", "Saving the protocol"] as const)
    : save.isError
      ? (["failed", `Not saved. ${signedWriteError(save.error)}`] as const)
      : (["idle", "Not saved yet"] as const);

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      aria-busy={save.isPending}
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (problems(draft).length > 0 || save.isPending || !canSign) return;
        save.mutate(draft, { onSuccess: onDone });
      }}
    >
      <ProtocolBuilder protocol={draft} onChange={setDraft} />
      {blocking.length > 0 && (
        <Notice role="alert" tone="alert" title="Before it can be saved">
          <ul className="list-disc pl-5">
            {blocking.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </Notice>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={!canSign}>{exists ? "Save protocol" : "Create protocol"}</Button>
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <StatusLine state={status[0]}>{status[1]}</StatusLine>
      </div>
      <SignPrompt action={exists ? "Saving the protocol" : "Creating the protocol"} />
    </form>
  );
}
