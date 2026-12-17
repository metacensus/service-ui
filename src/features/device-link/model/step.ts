import { ApiError, DeviceLink_State, type DeviceLink } from "@metacensus/library-api";

/** Whether a read failed because the link is gone: expired, or never there. Any other failure leaves what the last read said standing. */
export const isGone = (error: unknown): boolean => error instanceof ApiError && error.status === 404;

/** Where the new device stands. */
export type JoinStep = "start" | "show" | "ask" | "wait" | "signIn" | "expired";

/**
 * `link` is the last read of the link, `error` the latest read's failure if
 * it failed, and `proved` whether this device posted its possession. After
 * the join completed a 404 is the link's expiry, so the device tries to sign
 * in; before it, the code expired.
 */
export function joinStep(link: DeviceLink | undefined, error: unknown, proved: boolean): JoinStep {
  if (!link) return "start";
  if (isGone(error)) return proved ? "signIn" : "expired";
  switch (link.state) {
    case DeviceLink_State.Claimed:
      return proved ? "wait" : "ask";
    case DeviceLink_State.Proven:
      return "wait";
    case DeviceLink_State.Approved:
      return "signIn";
    default:
      return "show";
  }
}

/** Where the approving device stands: `link` is the code's link once found, `mine` whether this account claimed it. */
export type ApproveStep = "lookup" | "claim" | "wait" | "approve" | "expired";

export function approveStep(link: DeviceLink | undefined, error: unknown, mine: boolean): ApproveStep {
  if (!link) return "lookup";
  if (mine && isGone(error)) return "expired";
  if (!mine) return "claim";
  return link.state === DeviceLink_State.Proven || link.state === DeviceLink_State.Approved ? "approve" : "wait";
}
