import { AddDevice } from "@/features/device-link";
import { AuthShell } from "../AuthShell";

export default function AddDevicePage() {
  return (
    <AuthShell title="Add this device.">
      <AddDevice />
    </AuthShell>
  );
}
