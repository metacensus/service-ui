import { ApiError, DeviceLink_State, type DeviceLink } from "@metacensus/library-api";

/** Where the new device stands, from what its last read of the link says. */
export type JoinStep = "start" | "show" | "ask" | "wait" | "signIn" | "expired";

/**
 * `proved` is whether this device posted its possession; `read` is the link's
 * last read, or the error that read failed with. After Proven a 404 is read as
 * the link's expiry once the join completed, so the device tries to sign in.
 */
export function joinStep(read: DeviceLink | ApiError | undefined, proved: boolean): JoinStep {
  if (!read) return "start";
  if (read instanceof ApiError) return read.status !== 404 ? "wait" : proved ? "signIn" : "expired";
  switch (read.state) {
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
