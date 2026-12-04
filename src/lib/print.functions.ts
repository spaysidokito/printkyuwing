import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  orderStatusSchema,
  pricedPaperSizeSchema,
  printTypeSchema,
  submitOrderSchema,
  uploadTicketRequestSchema,
  documentConversionTicketSchema,
} from "@/lib/print-types";

export const getPublicIntakeConfigFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getPublicIntakeConfig } = await import("@/lib/print.server");
  return getPublicIntakeConfig();
});

export const createUploadTicketsFn = createServerFn({ method: "POST" })
  .validator(uploadTicketRequestSchema)
  .handler(async ({ data }) => {
    const { createUploadTickets } = await import("@/lib/print.server");
    return createUploadTickets(data.files);
  });

export const createWordConversionTicketFn = createServerFn({ method: "POST" })
  .validator(documentConversionTicketSchema)
  .handler(async ({ data }) => {
    const { createWordConversionTicket } = await import("@/lib/print.server");
    return createWordConversionTicket(data);
  });

export const submitPrintOrderFn = createServerFn({ method: "POST" })
  .validator(submitOrderSchema)
  .handler(async ({ data }) => {
    const { submitPrintOrder } = await import("@/lib/print.server");
    return submitPrintOrder(data);
  });

export const getPublicOrderStatusFn = createServerFn({ method: "GET" })
  .validator(z.object({ token: z.string().uuid("Invalid order status link.") }))
  .handler(async ({ data }) => {
    const { getPublicOrderStatus } = await import("@/lib/print.server");
    return getPublicOrderStatus(data.token);
  });

export const getAdminDashboardDataFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getAdminDashboardData } = await import("@/lib/print.server");
  return getAdminDashboardData();
});

export const updateAdminOrderStatusFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      orderId: z.string().uuid(),
      status: orderStatusSchema.optional(),
      isPaid: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { updateAdminOrderStatus } = await import("@/lib/print.server");
    await updateAdminOrderStatus({
      orderId: data.orderId,
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.isPaid !== undefined ? { isPaid: data.isPaid } : {}),
    });
    return { ok: true };
  });

export const reorderAdminQueueFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      orderId: z.string().uuid(),
      direction: z.enum(["up", "down"]),
    }),
  )
  .handler(async ({ data }) => {
    const { reorderAdminQueue } = await import("@/lib/print.server");
    await reorderAdminQueue(data);
    return { ok: true };
  });

export const updateAdminOrderDetailsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      orderId: z.string().uuid(),
      fileCopies: z
        .array(
          z.object({
            fileId: z.string().uuid(),
            copies: z.number().int().min(1).max(999),
          }),
        )
        .min(1)
        .max(20),
      notes: z.string().max(500),
      pageUpdates: z
        .array(
          z.object({
            pageId: z.string().uuid(),
            paperSize: pricedPaperSizeSchema,
            printType: printTypeSchema,
          }),
        )
        .max(1000),
    }),
  )
  .handler(async ({ data }) => {
    const { updateAdminOrderDetails } = await import("@/lib/print.server");
    await updateAdminOrderDetails(data);
    return { ok: true };
  });

export const getAdminFileDownloadUrlFn = createServerFn({ method: "POST" })
  .validator(z.object({ fileId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getAdminFileDownloadUrl } = await import("@/lib/print.server");
    return getAdminFileDownloadUrl(data.fileId);
  });

export const updateAdminPricesFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      rates: z
        .array(
          z.object({
            print_type: printTypeSchema,
            paper_size: pricedPaperSizeSchema,
            price_per_page: z.number().min(0).max(10000),
          }),
        )
        .length(9),
    }),
  )
  .handler(async ({ data }) => {
    const { updateAdminPrices } = await import("@/lib/print.server");
    await updateAdminPrices(data.rates);
    return { ok: true };
  });

export const updateAdminSettingsFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      shopName: z.string().trim().min(1).max(80),
      queueOpen: z.boolean(),
      maxFileSizeBytes: z.number().int().min(1048576).max(209715200),
      colorThresholdPercent: z.number().min(0.1).max(100),
      fileRetentionDays: z.number().int().min(1).max(365),
    }),
  )
  .handler(async ({ data }) => {
    const { updateAdminSettings } = await import("@/lib/print.server");
    await updateAdminSettings(data);
    return { ok: true };
  });

export const runAdminRetentionCleanupFn = createServerFn({ method: "POST" }).handler(async () => {
  const { runAdminRetentionCleanup } = await import("@/lib/print.server");
  return runAdminRetentionCleanup();
});

export const deleteAdminOrderFn = createServerFn({ method: "POST" })
  .validator(z.object({ orderId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { deleteAdminOrder } = await import("@/lib/print.server");
    await deleteAdminOrder(data.orderId);
    return { ok: true };
  });

export const resetAdminPrintDataFn = createServerFn({ method: "POST" }).handler(async () => {
  const { resetAdminPrintData } = await import("@/lib/print.server");
  return resetAdminPrintData();
});
