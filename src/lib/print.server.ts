import { createHash, createHmac, randomUUID } from "node:crypto";
import { getRequest } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireAdmin } from "@/lib/admin-session.server";
import { buildPrintOrderQuote } from "@/lib/print-pricing";
import {
  classifyPrintType,
  INCOMING_STORAGE_PATH_REGEX,
  PAPER_SIZES,
  PRINT_TYPES,
  STORAGE_BUCKET,
  type WordDocumentMimeType,
  submitOrderSchema,
  type AdminOrder,
  type AdminOrderFile,
  type AdminOrderPage,
  type AdminPrintSettings,
  type AnalyzedPage,
  type OrderStatus,
  type PaperSize,
  type PricedPaperSize,
  type PrintRate,
  type PrintType,
  type PublicIntakeConfig,
  type PublicOrderBreakdownItem,
  type PublicOrderStatus,
  type RetentionCleanupResult,
  type SubmitOrderPayload,
  type SubmitOrderResult,
  type StoredMimeType,
  type UploadTicket,
  type UploadTicketRequestFile,
  type UploadMimeType,
} from "@/lib/print-types";

const ACTIVE_STATUSES: readonly OrderStatus[] = ["waiting", "printing", "ready"];

function cents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isMissingCopiesColumnError(error: { message?: string } | null): boolean {
  return Boolean(
    error?.message &&
      /copies.*schema cache|column.*copies.*does not exist|Could not find the 'copies' column/i.test(error.message),
  );
}

function resolveLegacyFileCopies<T extends { copies: number }>(
  orderCopies: number,
  files: T[],
): T[] {
  if (orderCopies > 1 && files.length > 0 && files.every((file) => file.copies === 1)) {
    return files.map((file) => ({ ...file, copies: orderCopies }));
  }
  return files;
}

function getClientIp(): string {
  try {
    const request = getRequest();
    if (!request) return "unknown";
    const cfIp = request.headers.get("cf-connecting-ip");
    if (cfIp) return cfIp.trim();
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
    const realIp = request.headers.get("x-real-ip");
    if (realIp) return realIp.trim();
  } catch {
    // Request context may be unavailable outside HTTP lifecycle.
  }
  return "unknown";
}

export async function enforceRateLimit(
  action: string,
  maxRequests: number,
  windowMs: number,
): Promise<void> {
  const identifierHash = createHash("sha256")
    .update(`${action}:${getClientIp()}`, "utf8")
    .digest("hex");
  const now = new Date();
  const nowIso = now.toISOString();

  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("print_rate_limits")
    .select("identifier_hash, window_started_at, request_count")
    .eq("identifier_hash", identifierHash)
    .maybeSingle();

  if (fetchError) {
    console.error("[RateLimit] lookup failed:", fetchError.message);
    return;
  }

  if (!existing || now.getTime() - new Date(existing.window_started_at).getTime() >= windowMs) {
    await supabaseAdmin.from("print_rate_limits").upsert(
      {
        identifier_hash: identifierHash,
        window_started_at: nowIso,
        request_count: 1,
        updated_at: nowIso,
      },
      { onConflict: "identifier_hash" },
    );
    return;
  }

  if (existing.request_count >= maxRequests) {
    throw new Error("Too many requests right now. Please wait a few minutes and try again.");
  }

  await supabaseAdmin
    .from("print_rate_limits")
    .update({
      request_count: existing.request_count + 1,
      updated_at: nowIso,
    })
    .eq("identifier_hash", identifierHash);
}

async function assertAdmin(): Promise<void> {
  const isAdmin = await requireAdmin();
  if (!isAdmin) throw new Error("Admin authentication required.");
}

async function loadSettingsAndRates(): Promise<{
  settings: AdminPrintSettings;
  rates: PrintRate[];
}> {
  const [{ data: settingsRow, error: settingsErr }, { data: rateRows, error: ratesErr }] =
    await Promise.all([
      supabaseAdmin
        .from("print_settings")
        .select(
          "shop_name, queue_open, max_file_size_bytes, color_threshold_percent, file_retention_days",
        )
        .eq("id", 1)
        .single(),
      supabaseAdmin.from("print_prices").select("print_type, paper_size, price_per_page"),
    ]);

  if (settingsErr || !settingsRow) {
    throw new Error(settingsErr?.message || "Print shop settings could not be loaded.");
  }
  if (ratesErr || !rateRows) {
    throw new Error(ratesErr?.message || "Print pricing rates could not be loaded.");
  }

  const settings: AdminPrintSettings = {
    shopName: settingsRow.shop_name,
    queueOpen: settingsRow.queue_open,
    maxFileSizeBytes: Number(settingsRow.max_file_size_bytes),
    colorThresholdPercent: Number(settingsRow.color_threshold_percent),
    fileRetentionDays: Number(settingsRow.file_retention_days),
  };

  const rates: PrintRate[] = rateRows.map((row) => ({
    print_type: row.print_type as PrintType,
    paper_size: row.paper_size as PricedPaperSize,
    price_per_page: Number(row.price_per_page),
  }));

  return { settings, rates };
}

function extensionForMime(mimeType: UploadMimeType): "pdf" {
  switch (mimeType) {
    case "application/pdf":
      return "pdf";
  }
}

const DEFAULT_RATES: PrintRate[] = [
  { print_type: "bw", paper_size: "short", price_per_page: 2.0 },
  { print_type: "bw", paper_size: "a4", price_per_page: 2.5 },
  { print_type: "bw", paper_size: "long", price_per_page: 3.0 },
  { print_type: "color_s", paper_size: "short", price_per_page: 3.0 },
  { print_type: "color_s", paper_size: "a4", price_per_page: 3.0 },
  { print_type: "color_s", paper_size: "long", price_per_page: 3.0 },
  { print_type: "color_l", paper_size: "short", price_per_page: 5.0 },
  { print_type: "color_l", paper_size: "a4", price_per_page: 6.0 },
  { print_type: "color_l", paper_size: "long", price_per_page: 6.0 },
];

export async function getPublicIntakeConfig(): Promise<PublicIntakeConfig> {
  if (!process.env["SUPABASE_URL"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"]) {
    return {
      backendConfigured: false,
      settings: {
        shopName: "SACLI Printing Assistant",
        queueOpen: true,
        maxFileSizeBytes: 209715200,
        colorThresholdPercent: 15,
      },
      rates: DEFAULT_RATES,
      activeQueueCount: 0,
    };
  }

  const [{ settings, rates }, { count }] = await Promise.all([
    loadSettingsAndRates(),
    supabaseAdmin
      .from("print_orders")
      .select("id", { count: "exact", head: true })
      .in("status", [...ACTIVE_STATUSES]),
  ]);

  return {
    backendConfigured: true,
    settings: {
      shopName: settings.shopName,
      queueOpen: settings.queueOpen,
      maxFileSizeBytes: settings.maxFileSizeBytes,
      colorThresholdPercent: settings.colorThresholdPercent,
    },
    rates,
    activeQueueCount: count ?? 0,
  };
}

export async function createUploadTickets(
  files: UploadTicketRequestFile[],
): Promise<UploadTicket[]> {
  await enforceRateLimit("upload-ticket", 30, 5 * 60 * 1000);
  const { settings } = await loadSettingsAndRates();

  if (!settings.queueOpen) {
    throw new Error("The print queue is currently paused. Check back when the shop reopens.");
  }

  for (const file of files) {
    if (file.sizeBytes <= 0 || file.sizeBytes > settings.maxFileSizeBytes) {
      const limitMb = Math.round(settings.maxFileSizeBytes / (1024 * 1024));
      throw new Error(`"${file.name}" exceeds the ${limitMb} MB file size limit.`);
    }
  }

  const tickets: UploadTicket[] = [];
  for (const file of files) {
    const ext = extensionForMime(file.mimeType);
    const storagePath = `incoming/${randomUUID()}.${ext}`;
    const { data, error } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .createSignedUploadUrl(storagePath);
    if (error || !data) {
      throw new Error(error?.message || "Could not create an upload ticket for this file.");
    }
    tickets.push({
      path: data.path,
      token: data.token,
      signedUrl: data.signedUrl,
    });
  }

  return tickets;
}

export async function createWordConversionTicket(input: {
  mimeType: WordDocumentMimeType;
  sizeBytes: number;
}): Promise<{ url: string; token: string; maxFileSizeBytes: number }> {
  await enforceRateLimit("word-conversion-ticket", 20, 5 * 60 * 1000);
  const converterUrl = process.env["DOC_CONVERTER_URL"]?.trim().replace(/\/+$/, "");
  const secret = process.env["DOC_CONVERTER_SHARED_SECRET"];
  if (!converterUrl || !secret) {
    throw new Error(
      "Word document conversion is not configured yet. Upload a PDF or contact the print shop administrator.",
    );
  }
  if (secret.length < 32) {
    throw new Error("Word document conversion has an invalid server configuration.");
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(converterUrl);
  } catch {
    throw new Error("Word document conversion has an invalid service URL.");
  }
  if (baseUrl.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(baseUrl.hostname)) {
    throw new Error("The Word document conversion service must use HTTPS.");
  }
  if (
    baseUrl.username ||
    baseUrl.password ||
    baseUrl.search ||
    baseUrl.hash ||
    baseUrl.pathname !== "/"
  ) {
    throw new Error("The Word document conversion URL must be a service origin without a path.");
  }

  const { settings } = await loadSettingsAndRates();
  if (input.sizeBytes <= 0 || input.sizeBytes > settings.maxFileSizeBytes) {
    const limitMb = Math.round(settings.maxFileSizeBytes / (1024 * 1024));
    throw new Error(`Word documents must be smaller than ${limitMb} MB.`);
  }

  const payload = Buffer.from(
    JSON.stringify({
      exp: Math.floor(Date.now() / 1000) + 600,
      mimeType: input.mimeType,
      maxBytes: settings.maxFileSizeBytes,
      nonce: randomUUID(),
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");

  return {
    url: `${baseUrl.origin}/convert`,
    token: `${payload}.${signature}`,
    maxFileSizeBytes: settings.maxFileSizeBytes,
  };
}

function findUnitRate(rates: PrintRate[], printType: PrintType, paperSize: PaperSize): number {
  const effectiveSize: PricedPaperSize = paperSize === "unknown" ? "a4" : paperSize;
  const rate = rates.find(
    (item) => item.print_type === printType && item.paper_size === effectiveSize,
  );
  if (!rate) throw new Error(`Missing rate for ${printType} on ${effectiveSize}`);
  return Number(rate.price_per_page);
}

export async function submitPrintOrder(rawPayload: SubmitOrderPayload): Promise<SubmitOrderResult> {
  await enforceRateLimit("submit-order", 10, 5 * 60 * 1000);
  const payload = submitOrderSchema.parse(rawPayload);
  const { settings, rates } = await loadSettingsAndRates();

  if (!settings.queueOpen) {
    throw new Error(
      "The print queue is currently paused. New orders cannot be submitted right now.",
    );
  }

  const filesWithCopies = payload.files.map((file) => ({
    ...file,
    copies: file.copies ?? payload.copies ?? 1,
  }));
  const totalPages = filesWithCopies.reduce((sum, file) => sum + file.pages.length, 0);
  if (totalPages === 0 || totalPages > 1000) {
    throw new Error("Orders must contain between 1 and 1,000 pages total.");
  }

  const seenPaths = new Set<string>();
  for (const file of filesWithCopies) {
    if (!INCOMING_STORAGE_PATH_REGEX.test(file.storagePath)) {
      throw new Error(`Invalid storage path for "${file.originalName}".`);
    }
    if (seenPaths.has(file.storagePath)) {
      throw new Error("Duplicate uploaded file reference detected.");
    }
    seenPaths.add(file.storagePath);

    if (file.fileSizeBytes <= 0 || file.fileSizeBytes > settings.maxFileSizeBytes) {
      const limitMb = Math.round(settings.maxFileSizeBytes / (1024 * 1024));
      throw new Error(`"${file.originalName}" exceeds the ${limitMb} MB limit.`);
    }

    const { data: exists, error: existsErr } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .exists(file.storagePath);
    if (existsErr || !exists) {
      throw new Error(
        `Uploaded file "${file.originalName}" was not found in storage. Please re-upload and try again.`,
      );
    }
  }

  // Recompute printType and unit prices authoritatively on the server.
  const serverFiles = filesWithCopies.map((file) => {
    const pages = file.pages.map((page): AnalyzedPage & { unitPriceSnapshot: number } => {
      const printType = classifyPrintType(page.colorPercent, settings.colorThresholdPercent);
      const unitPriceSnapshot = findUnitRate(rates, printType, page.paperSize);
      return {
        pageNumber: page.pageNumber,
        paperSize: page.paperSize,
        printType,
        colorPercent: page.colorPercent,
        confidence: page.confidence,
        unitPriceSnapshot,
      };
    });
    const needsReview = pages.some((page) => page.paperSize === "unknown" || page.confidence < 0.7);
    return { ...file, pages, needsReview };
  });

  const quote = buildPrintOrderQuote(
    serverFiles.map((file) => ({ pages: file.pages, copies: file.copies })),
    rates,
  );

  const { data: topQueue } = await supabaseAdmin
    .from("print_orders")
    .select("queue_position")
    .in("status", [...ACTIVE_STATUSES])
    .order("queue_position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextPosition = Number(topQueue?.queue_position ?? 0) + 1;

  const { data: orderRow, error: orderErr } = await supabaseAdmin
    .from("print_orders")
    .insert({
      student_name: payload.studentName?.trim() || null,
      student_id: payload.studentId?.trim() || null,
      section: payload.section?.trim() || null,
      contact: payload.contact?.trim() || null,
      copies: 1,
      notes: payload.notes?.trim() ?? "",
      status: "waiting",
      is_paid: false,
      total_amount: quote.total,
      queue_position: nextPosition,
    })
    .select("id, status_token, queue_number, total_amount")
    .single();

  if (orderErr || !orderRow) {
    throw new Error(orderErr?.message || "Could not create your print order.");
  }

  try {
    for (const file of serverFiles) {
      const fileInsert = {
        order_id: orderRow.id,
        original_name: file.originalName,
        copies: file.copies,
        storage_path: file.storagePath,
        mime_type: file.mimeType,
        file_size_bytes: file.fileSizeBytes,
        page_count: file.pages.length,
        needs_review: file.needsReview,
      };
      let { data: fileRow, error: fileErr } = await supabaseAdmin
        .from("print_order_files")
        .insert(fileInsert)
        .select("id")
        .single();

      if (isMissingCopiesColumnError(fileErr)) {
        const { copies: _copies, ...legacyFileInsert } = fileInsert;
        const legacyInsert = await supabaseAdmin
          .from("print_order_files")
          .insert(legacyFileInsert)
          .select("id")
          .single();
        fileRow = legacyInsert.data;
        fileErr = legacyInsert.error;
      }

      if (fileErr || !fileRow) {
        throw new Error(fileErr?.message || `Could not save file "${file.originalName}".`);
      }

      const pageInserts = file.pages.map((page) => ({
        file_id: fileRow.id,
        page_number: page.pageNumber,
        paper_size: page.paperSize,
        print_type: page.printType,
        color_percent: page.colorPercent,
        confidence: page.confidence,
        unit_price_snapshot: page.unitPriceSnapshot,
      }));

      const { error: pagesErr } = await supabaseAdmin.from("print_order_pages").insert(pageInserts);
      if (pagesErr) {
        throw new Error(
          pagesErr.message || `Could not save page analysis for "${file.originalName}".`,
        );
      }
    }
  } catch (err) {
    await supabaseAdmin.from("print_orders").delete().eq("id", orderRow.id);
    throw err;
  }

  return {
    statusToken: orderRow.status_token,
    queueNumber: Number(orderRow.queue_number),
    totalAmount: Number(orderRow.total_amount),
  };
}

export async function getPublicOrderStatus(token: string): Promise<PublicOrderStatus | null> {
  const [{ data: order, error: orderErr }, { data: settingsRow }] = await Promise.all([
    supabaseAdmin
      .from("print_orders")
      .select(
        "id, queue_number, queue_position, copies, status, is_paid, total_amount, submitted_at, updated_at",
      )
      .eq("status_token", token)
      .maybeSingle(),
    supabaseAdmin.from("print_settings").select("shop_name").eq("id", 1).maybeSingle(),
  ]);

  if (orderErr) throw new Error(orderErr.message);
  if (!order) return null;

  let aheadCount = 0;
  if (order.status === "waiting") {
    const { data: activeRows } = await supabaseAdmin
      .from("print_orders")
      .select("id, queue_position, queue_number")
      .in("status", ["waiting", "printing"]);

    if (activeRows) {
      aheadCount = activeRows.filter(
        (row) =>
          row.id !== order.id &&
          (row.queue_position < order.queue_position ||
            (row.queue_position === order.queue_position && row.queue_number < order.queue_number)),
      ).length;
    }
  }

  let { data: fileRows, error: filesErr } = await supabaseAdmin
    .from("print_order_files")
    .select("id, original_name, page_count, copies, needs_review")
    .eq("order_id", order.id)
    .order("created_at", { ascending: true });

  if (isMissingCopiesColumnError(filesErr)) {
    const legacyQuery = await supabaseAdmin
      .from("print_order_files")
      .select("id, original_name, page_count, needs_review")
      .eq("order_id", order.id)
      .order("created_at", { ascending: true });
    fileRows = legacyQuery.data?.map((file) => ({ ...file, copies: 1 })) as typeof fileRows;
    filesErr = legacyQuery.error;
  }

  if (filesErr) throw new Error(filesErr.message);

  const resolvedFileRows = resolveLegacyFileCopies(order.copies, fileRows ?? []);
  const fileIds = resolvedFileRows.map((f) => f.id);
  const fileCopiesById = new Map(resolvedFileRows.map((file) => [file.id, file.copies]));
  const breakdownMap = new Map<string, PublicOrderBreakdownItem>();

  if (fileIds.length > 0) {
    const { data: pageRows, error: pagesErr } = await supabaseAdmin
      .from("print_order_pages")
      .select("file_id, print_type, paper_size, unit_price_snapshot")
      .in("file_id", fileIds);

    if (pagesErr) throw new Error(pagesErr.message);

    for (const page of pageRows ?? []) {
      const unitPrice = Number(page.unit_price_snapshot);
      const key = `${page.print_type}:${page.paper_size}:${unitPrice}`;
      const existing = breakdownMap.get(key);
      const pageCopies = fileCopiesById.get(page.file_id) ?? 1;
      if (existing) {
        existing.pageCount += pageCopies;
        existing.lineTotal = cents(existing.pageCount * existing.unitPrice);
      } else {
        breakdownMap.set(key, {
          printType: page.print_type as PrintType,
          paperSize: page.paper_size as PaperSize,
          pageCount: pageCopies,
          unitPrice,
          lineTotal: cents(pageCopies * unitPrice),
        });
      }
    }
  }

  return {
    shopName: settingsRow?.shop_name ?? "SACLI Printing Assistant",
    queueNumber: Number(order.queue_number),
    aheadCount,
    status: order.status as OrderStatus,
    isPaid: order.is_paid,
    totalAmount: Number(order.total_amount),
    submittedAt: order.submitted_at,
    updatedAt: order.updated_at,
    files: resolvedFileRows.map((f) => ({
      originalName: f.original_name,
      pageCount: f.page_count,
      copies: f.copies,
      needsReview: f.needs_review,
    })),
    breakdown: [...breakdownMap.values()].sort((a, b) =>
      `${a.printType}:${a.paperSize}`.localeCompare(`${b.printType}:${b.paperSize}`),
    ),
  };
}

export async function getAdminDashboardData(): Promise<{
  orders: AdminOrder[];
  rates: PrintRate[];
  settings: AdminPrintSettings;
}> {
  await assertAdmin();

  const [{ settings, rates }, { data: orderRows, error: ordersErr }] = await Promise.all([
    loadSettingsAndRates(),
    supabaseAdmin
      .from("print_orders")
      .select("*")
      .order("submitted_at", { ascending: false })
      .limit(500),
  ]);

  if (ordersErr) throw new Error(ordersErr.message);

  const orders = orderRows ?? [];
  const orderIds = orders.map((o) => o.id);

  const filesByOrder = new Map<string, AdminOrderFile[]>();
  const pagesByFile = new Map<string, AdminOrderPage[]>();

  if (orderIds.length > 0) {
    const { data: fileRows, error: filesErr } = await supabaseAdmin
      .from("print_order_files")
      .select("*")
      .in("order_id", orderIds)
      .order("created_at", { ascending: true });

    if (filesErr) throw new Error(filesErr.message);

    const filesByOrderRows = new Map<string, typeof fileRows>();
    for (const file of fileRows ?? []) {
      const list = filesByOrderRows.get(file.order_id) ?? [];
      list.push(file);
      filesByOrderRows.set(file.order_id, list);
    }

    const orderCopiesById = new Map(orders.map((order) => [order.id, order.copies]));
    const legacyCopiesByOrder = new Map<string, number>();
    for (const [orderId, files] of filesByOrderRows) {
      const orderCopies = orderCopiesById.get(orderId) ?? 1;
      if (orderCopies > 1 && files.length > 0 && files.every((file) => (file.copies ?? 1) === 1)) {
        legacyCopiesByOrder.set(orderId, orderCopies);
      }
    }

    const fileIds = (fileRows ?? []).map((f) => f.id);
    if (fileIds.length > 0) {
      const { data: pageRows, error: pagesErr } = await supabaseAdmin
        .from("print_order_pages")
        .select("*")
        .in("file_id", fileIds)
        .order("page_number", { ascending: true });

      if (pagesErr) throw new Error(pagesErr.message);

      for (const page of pageRows ?? []) {
        const list = pagesByFile.get(page.file_id) ?? [];
        list.push({
          id: page.id,
          fileId: page.file_id,
          pageNumber: page.page_number,
          paperSize: page.paper_size as PaperSize,
          printType: page.print_type as PrintType,
          colorPercent: Number(page.color_percent),
          confidence: Number(page.confidence),
          unitPriceSnapshot: Number(page.unit_price_snapshot),
        });
        pagesByFile.set(page.file_id, list);
      }
    }

    for (const file of fileRows ?? []) {
      const list = filesByOrder.get(file.order_id) ?? [];
      list.push({
        id: file.id,
        orderId: file.order_id,
        originalName: file.original_name,
        copies: legacyCopiesByOrder.get(file.order_id) ?? file.copies ?? 1,
        storagePath: file.storage_path,
        mimeType: file.mime_type as StoredMimeType,
        fileSizeBytes: Number(file.file_size_bytes),
        pageCount: file.page_count,
        needsReview: file.needs_review,
        deletedAt: file.deleted_at,
        createdAt: file.created_at,
        pages: pagesByFile.get(file.id) ?? [],
      });
      filesByOrder.set(file.order_id, list);
    }
  }

  const mappedOrders: AdminOrder[] = orders.map((order) => ({
    id: order.id,
    statusToken: order.status_token,
    queueNumber: Number(order.queue_number),
    queuePosition: Number(order.queue_position),
    studentName: order.student_name,
    studentId: order.student_id,
    section: order.section,
    contact: order.contact,
    copies: order.copies,
    notes: order.notes,
    status: order.status as OrderStatus,
    isPaid: order.is_paid,
    paidAt: order.paid_at,
    totalAmount: Number(order.total_amount),
    submittedAt: order.submitted_at,
    updatedAt: order.updated_at,
    files: filesByOrder.get(order.id) ?? [],
  }));

  return { orders: mappedOrders, rates, settings };
}

export async function updateAdminOrderStatus(input: {
  orderId: string;
  status?: OrderStatus;
  isPaid?: boolean;
}): Promise<void> {
  await assertAdmin();
  const nowIso = new Date().toISOString();
  const patch: {
    updated_at: string;
    status?: string;
    is_paid?: boolean;
    paid_at?: string | null;
  } = { updated_at: nowIso };
  if (input.status !== undefined) patch.status = input.status;
  if (input.isPaid !== undefined) {
    patch.is_paid = input.isPaid;
    patch.paid_at = input.isPaid ? nowIso : null;
  }

  const { error } = await supabaseAdmin.from("print_orders").update(patch).eq("id", input.orderId);
  if (error) throw new Error(error.message);
}

export async function reorderAdminQueue(input: {
  orderId: string;
  direction: "up" | "down";
}): Promise<void> {
  await assertAdmin();

  const { data: activeRows, error } = await supabaseAdmin
    .from("print_orders")
    .select("id, queue_position, queue_number")
    .in("status", [...ACTIVE_STATUSES])
    .order("queue_position", { ascending: true })
    .order("queue_number", { ascending: true });

  if (error) throw new Error(error.message);
  if (!activeRows || activeRows.length < 2) return;

  const index = activeRows.findIndex((row) => row.id === input.orderId);
  if (index === -1) return;

  const targetIndex = input.direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= activeRows.length) return;

  const orderedIds = activeRows.map((r) => r.id);
  const currentId = orderedIds[index]!;
  const swapId = orderedIds[targetIndex]!;
  orderedIds[index] = swapId;
  orderedIds[targetIndex] = currentId;

  const nowIso = new Date().toISOString();
  await Promise.all(
    orderedIds.map((id, pos) =>
      supabaseAdmin
        .from("print_orders")
        .update({ queue_position: pos + 1, updated_at: nowIso })
        .eq("id", id),
    ),
  );
}

export async function updateAdminOrderDetails(input: {
  orderId: string;
  fileCopies: Array<{ fileId: string; copies: number }>;
  notes: string;
  pageUpdates: Array<{ pageId: string; paperSize: PricedPaperSize; printType: PrintType }>;
}): Promise<void> {
  await assertAdmin();

  const [{ rates }, { data: fileRows, error: filesErr }] = await Promise.all([
    loadSettingsAndRates(),
    supabaseAdmin.from("print_order_files").select("id").eq("order_id", input.orderId),
  ]);
  if (filesErr) throw new Error(filesErr.message);

  const fileIds = (fileRows ?? []).map((f) => f.id);
  const copiesByFileId = new Map(input.fileCopies.map((item) => [item.fileId, item.copies]));
  if (
    copiesByFileId.size !== fileIds.length ||
    fileIds.some((fileId) => !copiesByFileId.has(fileId))
  ) {
    throw new Error("Copy counts must be provided for every file in this order.");
  }
  const updateMap = new Map(input.pageUpdates.map((u) => [u.pageId, u]));

  let totalAmount = 0;
  if (fileIds.length > 0) {
    const { data: pageRows, error: pagesErr } = await supabaseAdmin
      .from("print_order_pages")
      .select("id, file_id, paper_size, print_type, confidence, unit_price_snapshot")
      .in("file_id", fileIds);
    if (pagesErr) throw new Error(pagesErr.message);

    const fileReviewState = new Map<string, boolean>();
    for (const fileId of fileIds) fileReviewState.set(fileId, false);

    for (const page of pageRows ?? []) {
      const override = updateMap.get(page.id);
      const fileCopies = copiesByFileId.get(page.file_id);
      if (fileCopies === undefined) {
        throw new Error("A page references a file outside this order.");
      }
      if (override) {
        const unitPrice = findUnitRate(rates, override.printType, override.paperSize);
        totalAmount = cents(totalAmount + unitPrice * fileCopies);
        const { error: updErr } = await supabaseAdmin
          .from("print_order_pages")
          .update({
            paper_size: override.paperSize,
            print_type: override.printType,
            confidence: 1,
            unit_price_snapshot: unitPrice,
          })
          .eq("id", page.id);
        if (updErr) throw new Error(updErr.message);
      } else {
        totalAmount = cents(totalAmount + Number(page.unit_price_snapshot) * fileCopies);
        if (page.paper_size === "unknown" || Number(page.confidence) < 0.7) {
          fileReviewState.set(page.file_id, true);
        }
      }
    }

    const reviewUpdates = await Promise.all(
      [...fileReviewState.entries()].map(([fileId, needsReview]) =>
        supabaseAdmin
          .from("print_order_files")
          .update({ needs_review: needsReview })
          .eq("id", fileId),
      ),
    );
    const reviewUpdateError = reviewUpdates.find((result) => result.error)?.error;
    if (reviewUpdateError) throw new Error(reviewUpdateError.message);
  }

  const copyUpdates = await Promise.all(
    input.fileCopies.map(({ fileId, copies }) =>
      supabaseAdmin
        .from("print_order_files")
        .update({ copies })
        .eq("id", fileId)
        .eq("order_id", input.orderId),
    ),
  );
  const copyUpdateError = copyUpdates.find((result) => result.error)?.error;
  if (copyUpdateError) throw new Error(copyUpdateError.message);

  const { error: orderErr } = await supabaseAdmin
    .from("print_orders")
    .update({
      copies: 1,
      notes: input.notes.trim(),
      total_amount: totalAmount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.orderId);

  if (orderErr) throw new Error(orderErr.message);
}

export async function getAdminFileDownloadUrl(
  fileId: string,
): Promise<{ url: string; fileName: string }> {
  await assertAdmin();

  const { data: file, error } = await supabaseAdmin
    .from("print_order_files")
    .select("order_id, storage_path, original_name, deleted_at")
    .eq("id", fileId)
    .maybeSingle();

  if (error || !file) throw new Error("File record was not found.");
  if (file.deleted_at) throw new Error("This file was already removed by retention cleanup.");

  const { data: signed, error: signErr } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(file.storage_path, 60, { download: file.original_name });

  if (signErr || !signed?.signedUrl) {
    throw new Error(signErr?.message || "Could not generate a download link.");
  }

  const { error: statusErr } = await supabaseAdmin
    .from("print_orders")
    .update({ status: "printing", updated_at: new Date().toISOString() })
    .eq("id", file.order_id)
    .eq("status", "waiting");
  if (statusErr) throw new Error(statusErr.message);

  return { url: signed.signedUrl, fileName: file.original_name };
}

export async function updateAdminPrices(rates: PrintRate[]): Promise<void> {
  await assertAdmin();

  for (const printType of PRINT_TYPES) {
    for (const paperSize of PAPER_SIZES) {
      const match = rates.find((r) => r.print_type === printType && r.paper_size === paperSize);
      if (!match || !Number.isFinite(match.price_per_page) || match.price_per_page < 0) {
        throw new Error(`Invalid rate for ${printType} (${paperSize}).`);
      }
    }
  }

  const nowIso = new Date().toISOString();
  const rows = rates.map((r) => ({
    print_type: r.print_type,
    paper_size: r.paper_size,
    price_per_page: cents(r.price_per_page),
    updated_at: nowIso,
  }));

  const { error } = await supabaseAdmin
    .from("print_prices")
    .upsert(rows, { onConflict: "print_type,paper_size" });

  if (error) throw new Error(error.message);
}

export async function updateAdminSettings(settings: AdminPrintSettings): Promise<void> {
  await assertAdmin();

  const { error } = await supabaseAdmin
    .from("print_settings")
    .update({
      shop_name: settings.shopName.trim() || "SACLI Printing Assistant",
      queue_open: settings.queueOpen,
      max_file_size_bytes: settings.maxFileSizeBytes,
      color_threshold_percent: settings.colorThresholdPercent,
      file_retention_days: settings.fileRetentionDays,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);

  if (error) throw new Error(error.message);
}

export async function runRetentionCleanup(): Promise<RetentionCleanupResult> {
  const { settings } = await loadSettingsAndRates();
  const cutoffIso = new Date(
    Date.now() - settings.fileRetentionDays * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: expiredFiles, error: filesErr } = await supabaseAdmin
    .from("print_order_files")
    .select("id, storage_path")
    .is("deleted_at", null)
    .lt("created_at", cutoffIso)
    .limit(200);

  if (filesErr) throw new Error(filesErr.message);

  let deletedFiles = 0;
  if (expiredFiles && expiredFiles.length > 0) {
    const paths = expiredFiles.map((f) => f.storage_path);
    const { error: removeErr } = await supabaseAdmin.storage.from(STORAGE_BUCKET).remove(paths);
    if (removeErr) {
      console.error("[Cleanup] Storage removal warning:", removeErr.message);
    }

    const ids = expiredFiles.map((f) => f.id);
    const { error: markErr } = await supabaseAdmin
      .from("print_order_files")
      .update({ deleted_at: new Date().toISOString() })
      .in("id", ids);

    if (markErr) throw new Error(markErr.message);
    deletedFiles = expiredFiles.length;
  }

  const rateLimitCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: deletedLimits } = await supabaseAdmin
    .from("print_rate_limits")
    .delete()
    .lt("updated_at", rateLimitCutoff)
    .select("identifier_hash");

  return {
    deletedFiles,
    deletedRateLimits: deletedLimits?.length ?? 0,
    retentionDays: settings.fileRetentionDays,
  };
}

export async function runAdminRetentionCleanup(): Promise<RetentionCleanupResult> {
  await assertAdmin();
  return runRetentionCleanup();
}

export async function deleteAdminOrder(orderId: string): Promise<void> {
  await assertAdmin();

  // Get order files for cleanup
  const { data: orderFiles, error: filesError } = await supabaseAdmin
    .from("print_order_files")
    .select("storage_path")
    .eq("order_id", orderId);

  if (filesError) {
    throw new Error(`Failed to fetch order files: ${filesError.message}`);
  }

  // Delete files from storage
  if (orderFiles && orderFiles.length > 0) {
    const filePaths = orderFiles.map((f) => f.storage_path);
    const { error: storageError } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .remove(filePaths);

    if (storageError) {
      console.error("Failed to delete storage files:", storageError);
      // Continue with order deletion even if storage cleanup fails
    }
  }

  // Delete the order (cascades to files and pages)
  const { error: deleteError } = await supabaseAdmin
    .from("print_orders")
    .delete()
    .eq("id", orderId);

  if (deleteError) {
    throw new Error(`Failed to delete order: ${deleteError.message}`);
  }
}

export async function resetAdminPrintData(): Promise<{
  deletedOrders: number;
  deletedFiles: number;
}> {
  await assertAdmin();

  const { data: settings, error: settingsError } = await supabaseAdmin
    .from("print_settings")
    .select("queue_open")
    .eq("id", 1)
    .single();

  if (settingsError || !settings) {
    throw new Error(settingsError?.message || "Could not verify the print queue state.");
  }
  if (settings.queue_open) {
    throw new Error("Pause the public queue in Prices & Settings before resetting order data.");
  }

  const pageSize = 500;
  const filePaths: string[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabaseAdmin
      .from("print_order_files")
      .select("storage_path")
      .order("storage_path", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) {
      throw new Error(`Could not load stored order files: ${error.message}`);
    }

    filePaths.push(...(data ?? []).map((file) => file.storage_path));
    if (!data || data.length < pageSize) break;
  }

  const orderIds: string[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabaseAdmin
      .from("print_orders")
      .select("id")
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) {
      throw new Error(`Could not load order records: ${error.message}`);
    }

    orderIds.push(...(data ?? []).map((order) => order.id));
    if (!data || data.length < pageSize) break;
  }

  const storageBatchSize = 100;
  for (let offset = 0; offset < filePaths.length; offset += storageBatchSize) {
    const paths = filePaths.slice(offset, offset + storageBatchSize);
    const { error } = await supabaseAdmin.storage.from(STORAGE_BUCKET).remove(paths);
    if (error) {
      throw new Error(
        `Could not remove uploaded files: ${error.message}. Order records were left in place; retry the reset after resolving the storage error.`,
      );
    }
  }

  let deletedOrders = 0;
  for (let offset = 0; offset < orderIds.length; offset += pageSize) {
    const batch = orderIds.slice(offset, offset + pageSize);
    const { data, error } = await supabaseAdmin
      .from("print_orders")
      .delete()
      .in("id", batch)
      .select("id");
    if (error) {
      throw new Error(
        `Could not delete all order records (${deletedOrders} of ${orderIds.length} deleted): ${error.message}. Retry the reset to remove any remaining records.`,
      );
    }
    if (!data) {
      throw new Error(
        `Could not verify deletion of order records (${deletedOrders} of ${orderIds.length} deleted). Retry the reset to remove any remaining records.`,
      );
    }
    deletedOrders += data.length;
  }

  return { deletedOrders, deletedFiles: filePaths.length };
}
