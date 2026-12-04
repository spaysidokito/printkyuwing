import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createSignedUrl,
  fileMaybeSingle,
  fileQuery,
  from,
  requireAdmin,
  state,
  supabaseAdmin,
  updateById,
  updateByStatus,
} = vi.hoisted(() => {
  const state = {
    file: {
      order_id: "order-id",
      storage_path: "orders/order-id/document.pdf",
      original_name: "document.pdf",
      deleted_at: null as string | null,
    },
    updateValues: null as Record<string, unknown> | null,
    updateError: null as { message: string } | null,
  };
  const fileMaybeSingle = vi.fn();
  const createSignedUrl = vi.fn();
  const requireAdmin = vi.fn();
  const fileQuery = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: fileMaybeSingle,
  };
  fileQuery.select.mockReturnValue(fileQuery);
  fileQuery.eq.mockReturnValue(fileQuery);

  const updateByStatus = vi.fn(() => Promise.resolve({ error: state.updateError }));
  const updateById = vi.fn(() => ({ eq: updateByStatus }));
  const update = vi.fn((values: Record<string, unknown>) => {
    state.updateValues = values;
    return { eq: updateById };
  });
  const from = vi.fn((table: string) => (table === "print_order_files" ? fileQuery : { update }));
  const supabaseAdmin = {
    from,
    storage: { from: vi.fn(() => ({ createSignedUrl })) },
  };

  return {
    createSignedUrl,
    fileMaybeSingle,
    fileQuery,
    from,
    requireAdmin,
    state,
    supabaseAdmin,
    updateById,
    updateByStatus,
  };
});

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin,
}));

vi.mock("@/lib/admin-session.server", () => ({
  requireAdmin,
}));

import { getAdminFileDownloadUrl } from "@/lib/print.server";

describe("admin file downloads", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.updateValues = null;
    state.updateError = null;
    fileMaybeSingle.mockResolvedValue({ data: state.file, error: null });
    createSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://storage.example/document.pdf" },
      error: null,
    });
    requireAdmin.mockResolvedValue(true);
  });

  it("moves only waiting orders to printing when generating a download link", async () => {
    await expect(getAdminFileDownloadUrl("file-id")).resolves.toEqual({
      url: "https://storage.example/document.pdf",
      fileName: "document.pdf",
    });

    expect(fileQuery.select).toHaveBeenCalledWith(
      "order_id, storage_path, original_name, deleted_at",
    );
    expect(updateById).toHaveBeenCalledWith("id", "order-id");
    expect(updateByStatus).toHaveBeenCalledWith("status", "waiting");
    expect(state.updateValues).toMatchObject({ status: "printing" });
    expect(state.updateValues?.updated_at).toEqual(expect.any(String));
  });

  it("surfaces status update failures instead of returning a download link", async () => {
    state.updateError = { message: "Could not update order status." };

    await expect(getAdminFileDownloadUrl("file-id")).rejects.toThrow(
      "Could not update order status.",
    );
  });
});
