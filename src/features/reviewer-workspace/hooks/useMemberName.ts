"use client";

import { useCallback } from "react";
import { memberName, useTopicMembers } from "@/features/members";

/** A member's name by user id, as the rest of the app names them: the id until the members are read. */
export function useMemberName(topicId: string): (userId: string) => string {
  const members = useTopicMembers(topicId).members;
  return useCallback(
    (userId: string) => {
      const found = members?.find((m) => m.id === userId);
      return found ? memberName(found) : userId;
    },
    [members]
  );
}
