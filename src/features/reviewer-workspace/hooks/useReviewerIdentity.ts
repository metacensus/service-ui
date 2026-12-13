"use client";

import { useSelf } from "@/hooks/useGetUserId";

/** The signed-in member, by name: the reviewer every decision and comment carries. */
export function useReviewerIdentity(): string | null {
  const self = useSelf().data;
  return self?.name || self?.email || null;
}
