import { DeviceLink_State, type DeviceLink } from "@metacensus/library-api";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/lib/apiClient";
import queryClient from "@/lib/queryClient";
import { routes } from "@/lib/routes";
import { router } from "@/router";
import { lookupQuery } from "../data/deviceLink";

const pending: DeviceLink = {
  id: "link:1",
  recorded: "2026-01-01T12:00:00Z",
  publicKey: "k",
  credentialId: "AQID",
  deviceLabel: "Chrome on macOS",
  code: "BCDFGHJK",
  state: DeviceLink_State.Pending,
};

const markup = async (entry: string) => {
  router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [entry] }) });
  await router.load();
  return renderToString(<RouterProvider router={router} />);
};

beforeEach(() => {
  queryClient.clear();
  vi.restoreAllMocks();
});

describe(routes.app.device, () => {
  it("asks for a passkey before it opens a link, and needs no session", async () => {
    const html = await markup(routes.app.device);

    expect(html).toContain("Add this device.");
    expect(html).toContain("Create a passkey for this device");
  });
});

describe(routes.app.approveDevice, () => {
  beforeEach(() => {
    vi.spyOn(apiClient, "resume").mockResolvedValue(true);
    vi.spyOn(apiClient, "listKeys").mockResolvedValue([{ id: "key:1" }] as never);
  });

  it("asks for a code when the link carries none", async () => {
    const html = await markup(routes.app.approveDevice);

    expect(html).toContain("Approve a device.");
    expect(html).toContain("Look up");
    expect(html).not.toContain("Only approve a device you are holding");
  });

  it("shows the device a link's code names, with the warning, before anything is claimed", async () => {
    queryClient.setQueryData(lookupQuery("BCDFGHJK").queryKey, pending);

    const html = await markup(`${routes.app.approveDevice}#BCDF-GHJK`);

    expect(html).toContain("Chrome on macOS");
    expect(html).toContain("BCDF-GHJK");
    expect(html).toContain("Only approve a device you are holding. MetaCensus never asks you to approve a device for anyone.");
    expect(html).toContain("This is my device");
  });
});
