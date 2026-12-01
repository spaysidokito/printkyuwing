import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches student intake, status, and admin routes instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    expect(router.matchRoutes("/").at(-1)?.routeId).not.toBe(rootRouteId);
    expect(
      router.matchRoutes("/status/123e4567-e89b-42d3-a456-426614174000").at(-1)?.routeId,
    ).not.toBe(rootRouteId);
    expect(router.matchRoutes("/admin").at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
