import { ApiError } from "@metacensus/library-api";
import { MutationObserver, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const { createTopic, failure } = vi.hoisted(() => ({
  createTopic: vi.fn(),
  failure: { error: undefined as Error | undefined },
}));
vi.mock("@/lib/apiClient", () => ({ apiClient: { createTopic } }));
// A server render runs no submit, so a failed one is set on the mutation's result.
vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useMutation: ((options) => {
      const result = actual.useMutation(options);
      return failure.error ? { ...result, error: failure.error } : result;
    }) as typeof actual.useMutation,
  };
});

import { createTopicMutation } from "../data/createTopic";
import { CreateTopicDialog } from "./CreateTopicDialog";

const render = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <CreateTopicDialog open onClose={() => {}} />
    </QueryClientProvider>
  );

const content = { name: "Statins", description: "Do statins help?" };

function submit(queryClient: QueryClient, onCreated: () => void) {
  const observer = new MutationObserver(queryClient, createTopicMutation(queryClient, onCreated));
  return { observer, done: observer.mutate(content).catch(() => {}) };
}

describe("creating a topic", () => {
  it("signs the create, refreshes the topics, then closes", async () => {
    createTopic.mockResolvedValue({ id: "topic:1", ...content });
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const onCreated = vi.fn();

    await submit(queryClient, onCreated).done;

    expect(createTopic).toHaveBeenCalledWith({ content });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["topics"] });
    expect(onCreated).toHaveBeenCalledOnce();
    expect(invalidate.mock.invocationCallOrder[0]).toBeLessThan(onCreated.mock.invocationCallOrder[0]);
  });

  it("keeps the dialog open on a failed create", async () => {
    createTopic.mockRejectedValue(new ApiError("POST", "/topic", 400, "bad"));
    const queryClient = new QueryClient();
    const onCreated = vi.fn();

    const { observer, done } = submit(queryClient, onCreated);
    await done;

    expect(observer.getCurrentResult().error).toBeInstanceOf(ApiError);
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("holds the name and description fields and the passkey prompt", () => {
    const html = render();

    expect(html).toContain("Create a topic");
    expect(html).toMatch(/<label[^>]*>Name<\/label>/);
    expect(html).toMatch(/<label[^>]*>Description<\/label>/);
    expect(html).toContain("Creating a topic asks your device");
  });

  it("says why a create failed, in an alert", () => {
    failure.error = new ApiError("POST", "/topic", 400, "bad");
    try {
      expect(render()).toMatch(
        /<div[^>]*role="alert"[^>]*>.*We couldn(&#x27;|')t save this\. Check your details and try again\./
      );
    } finally {
      failure.error = undefined;
    }
  });
});
