import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  PauseCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { AnalyzedFileList, type QueuedClientFile } from "@/components/print/AnalyzedFileList";
import { FileUploadZone } from "@/components/print/FileUploadZone";
import { PriceSummaryCard } from "@/components/print/PriceSummaryCard";
import { RateScheduleCard } from "@/components/print/RateScheduleCard";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { analyzePrintFile } from "@/lib/print-analysis";
import {
  createWordConversionTicketFn,
  createUploadTicketsFn,
  getPublicIntakeConfigFn,
  submitPrintOrderFn,
} from "@/lib/print.functions";
import { uploadFileWithTicket } from "@/lib/storage-upload";
import {
  normalizeIntakeFileMimeType,
  type IntakeFileMimeType,
  type PublicIntakeConfig,
} from "@/lib/print-types";

const RECENT_ORDER_STORAGE_KEY = "printqueue_recent_order";

interface RecentOrderBanner {
  statusToken: string;
  queueNumber: number;
  submittedAt: string;
}

async function prepareFileForAnalysis(file: File, maxFileSizeBytes: number): Promise<File> {
  const mimeType = normalizeIntakeFileMimeType(file);
  if (!mimeType) throw new Error("Choose a PDF, DOC, or DOCX file.");
  if (mimeType === "application/pdf") return file;

  const ticket = await createWordConversionTicketFn({
    data: { mimeType, sizeBytes: file.size },
  });
  const formData = new FormData();
  formData.append("file", file, file.name);
  const response = await fetch(ticket.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${ticket.token}` },
    body: formData,
  });

  if (!response.ok) {
    const responseText = await response.text();
    let message = `Could not convert this Word file (HTTP ${response.status}).`;
    try {
      const body = JSON.parse(responseText) as { detail?: unknown };
      if (typeof body.detail === "string" && body.detail.trim()) message = body.detail;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    throw new Error(message);
  }

  const pdfBlob = await response.blob();
  if (pdfBlob.size > Math.min(maxFileSizeBytes, ticket.maxFileSizeBytes)) {
    throw new Error("The converted PDF exceeds the print shop's file size limit.");
  }
  if ((await pdfBlob.slice(0, 5).text()) !== "%PDF-") {
    throw new Error("The conversion service returned an invalid PDF.");
  }

  const pdfName = file.name.replace(/\.docx?$/i, ".pdf");
  return new File([pdfBlob], pdfName, { type: "application/pdf", lastModified: file.lastModified });
}

export const Route = createFileRoute("/")({
  loader: () => getPublicIntakeConfigFn(),
  head: () => ({
    meta: [
      { title: "SACLI Printing Assistant — Submit Print Order" },
      {
        name: "description",
        content:
          "Upload PDF or Word documents, get an instant page-by-page estimate, and join the SACLI print queue.",
      },
    ],
  }),
  component: StudentIntakePage,
});

function StudentIntakePage() {
  const initialConfig = Route.useLoaderData();
  const navigate = useNavigate();

  const { data: config } = useQuery<PublicIntakeConfig>({
    queryKey: ["public-intake-config"],
    queryFn: () => getPublicIntakeConfigFn(),
    initialData: initialConfig,
    refetchInterval: 15_000,
  });

  const [files, setFiles] = useState<QueuedClientFile[]>([]);
  const [studentName, setStudentName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [section, setSection] = useState("");
  const [contact, setContact] = useState("");
  const [notes, setNotes] = useState("");
  const [submitPhase, setSubmitPhase] = useState<"idle" | "tickets" | "uploading" | "submitting">(
    "idle",
  );
  const [uploadProgressText, setUploadProgressText] = useState("");
  const [recentOrder, setRecentOrder] = useState<RecentOrderBanner | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_ORDER_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as RecentOrderBanner;
      if (parsed?.statusToken && parsed?.queueNumber) {
        setRecentOrder(parsed);
      }
    } catch {
      // Ignore malformed storage values.
    }
  }, []);

  const runAnalysisForItem = async (
    localId: string,
    file: File,
    thresholdPercent: number,
    maxFileSizeBytes: number,
  ) => {
    try {
      const printableFile = await prepareFileForAnalysis(file, maxFileSizeBytes);
      if (printableFile !== file) {
        setFiles((prev) =>
          prev.map((item) =>
            item.localId === localId
              ? { ...item, processingMessage: "Analyzing converted PDF…" }
              : item,
          ),
        );
      }

      const pages = await analyzePrintFile(printableFile, thresholdPercent, (completed, total) => {
        setFiles((prev) =>
          prev.map((item) =>
            item.localId === localId
              ? { ...item, progressCompleted: completed, progressTotal: total }
              : item,
          ),
        );
      });

      const needsReview = pages.some(
        (page) => page.paperSize === "unknown" || page.confidence < 0.7,
      );
      setFiles((prev) =>
        prev.map((item) =>
          item.localId === localId
            ? {
                ...item,
                file: printableFile,
                mimeType: "application/pdf",
                status: "ready",
                progressCompleted: pages.length,
                progressTotal: pages.length,
                processingMessage: undefined,
                pages,
                needsReview,
              }
            : item,
        ),
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not read this file. Make sure it is not password-protected or corrupted.";
      setFiles((prev) =>
        prev.map((item) =>
          item.localId === localId ? { ...item, status: "error", errorMessage: message } : item,
        ),
      );
    }
  };

  const handleFilesAccepted = (accepted: Array<{ file: File; mimeType: IntakeFileMimeType }>) => {
    const newItems: QueuedClientFile[] = accepted.map(({ file, mimeType }) => ({
      localId: crypto.randomUUID(),
      file,
      mimeType: "application/pdf",
      status: "analyzing",
      progressCompleted: 0,
      progressTotal: 0,
      processingMessage: mimeType === "application/pdf" ? undefined : "Converting Word document…",
      pages: [],
      copies: 1,
      needsReview: false,
    }));

    setFiles((prev) => [...prev, ...newItems]);
    for (const item of newItems) {
      void runAnalysisForItem(
        item.localId,
        item.file,
        config.settings.colorThresholdPercent,
        config.settings.maxFileSizeBytes,
      );
    }
  };

  const handleRemoveFile = (localId: string) => {
    setFiles((prev) => prev.filter((item) => item.localId !== localId));
  };

  const handleCopiesChange = (localId: string, copies: number) => {
    setFiles((prev) => prev.map((item) => (item.localId === localId ? { ...item, copies } : item)));
  };

  const handleRetryFile = (localId: string) => {
    const target = files.find((item) => item.localId === localId);
    if (!target) return;
    setFiles((prev) =>
      prev.map((item) =>
        item.localId === localId
          ? {
              ...item,
              status: "analyzing",
              progressCompleted: 0,
              progressTotal: 0,
              processingMessage:
                normalizeIntakeFileMimeType(item.file) === "application/pdf"
                  ? undefined
                  : "Converting Word document…",
            }
          : item,
      ),
    );
    void runAnalysisForItem(
      localId,
      target.file,
      config.settings.colorThresholdPercent,
      config.settings.maxFileSizeBytes,
    );
  };

  const isAnalyzing = files.some((f) => f.status === "analyzing");
  const hasErrors = files.some((f) => f.status === "error");
  const readyFiles = useMemo(() => files.filter((f) => f.status === "ready"), [files]);
  const hasIdentity = studentName.trim().length > 0 || studentId.trim().length > 0;
  const isSubmitting = submitPhase !== "idle";
  const canSubmit =
    config.backendConfigured &&
    config.settings.queueOpen &&
    readyFiles.length > 0 &&
    !isAnalyzing &&
    !hasErrors &&
    hasIdentity &&
    !isSubmitting;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!config.settings.queueOpen) {
      toast.error("The print queue is currently paused.");
      return;
    }
    if (!hasIdentity) {
      toast.error("Enter either your student name or student ID.");
      return;
    }
    if (readyFiles.length === 0 || isAnalyzing || hasErrors) {
      toast.error("Wait for all attached files to finish analyzing first.");
      return;
    }

    try {
      setSubmitPhase("tickets");
      setUploadProgressText("Requesting secure upload slots…");

      const tickets = await createUploadTicketsFn({
        data: {
          files: readyFiles.map((item) => ({
            name: item.file.name,
            mimeType: item.mimeType,
            sizeBytes: item.file.size,
          })),
        },
      });

      setSubmitPhase("uploading");
      for (let i = 0; i < readyFiles.length; i += 1) {
        const item = readyFiles[i]!;
        const ticket = tickets[i];
        if (!ticket) throw new Error("Missing upload ticket for file.");
        setUploadProgressText(`Uploading file ${i + 1} of ${readyFiles.length}…`);
        await uploadFileWithTicket(ticket, item.file, item.mimeType);
      }

      setSubmitPhase("submitting");
      setUploadProgressText("Finalizing queue number…");

      const result = await submitPrintOrderFn({
        data: {
          ...(studentName.trim() ? { studentName: studentName.trim() } : {}),
          ...(studentId.trim() ? { studentId: studentId.trim() } : {}),
          ...(section.trim() ? { section: section.trim() } : {}),
          ...(contact.trim() ? { contact: contact.trim() } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          files: readyFiles.map((item, idx) => ({
            storagePath: tickets[idx]!.path,
            originalName: item.file.name,
            mimeType: item.mimeType,
            fileSizeBytes: item.file.size,
            copies: item.copies,
            pages: item.pages,
          })),
        },
      });

      try {
        window.localStorage.setItem(
          RECENT_ORDER_STORAGE_KEY,
          JSON.stringify({
            statusToken: result.statusToken,
            queueNumber: result.queueNumber,
            submittedAt: new Date().toISOString(),
          }),
        );
      } catch {
        // Ignore storage quota issues.
      }

      toast.success(`Order #${result.queueNumber} submitted!`);
      await navigate({ to: "/status/$token", params: { token: result.statusToken } });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not submit your print order.";
      toast.error(message);
    } finally {
      setSubmitPhase("idle");
      setUploadProgressText("");
    }
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-primary/20 bg-primary text-primary-foreground shadow-[0_8px_30px_oklch(0.69_0.19_142/12%)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/sacli-logo.svg"
              alt=""
              className="h-10 w-10 rounded-[0.9rem] shadow-sm"
            />
            <div>
              <h1 className="text-sm font-bold leading-tight tracking-tight sm:text-base">
                SACLI Printing Assistant
              </h1>
              <p className="mt-0.5 text-[11px] font-medium text-white/75">Smart print orders</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {config.settings.queueOpen ? (
              <Badge
                variant="outline"
                className="rounded-full border-white/30 bg-white/15 px-2.5 text-white"
              >
                <CheckCircle2 className="mr-1 h-3 w-3" />
                Open · {config.activeQueueCount} active
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="rounded-full border-white/30 bg-white/15 text-white"
              >
                <PauseCircle className="mr-1 h-3 w-3" />
                Queue Paused
              </Badge>
            )}
            <Link
              to="/admin"
              title="Staff admin"
              aria-label="Staff admin"
              className="hidden rounded-full px-2 py-1.5 text-[10px] font-medium text-white/50 transition-colors hover:bg-white/10 hover:text-white/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white/70 sm:inline-flex"
            >
              Staff
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pb-10 pt-7 sm:px-6 sm:pb-14 sm:pt-10">
        <section className="relative overflow-hidden rounded-[1.75rem] border border-primary/15 bg-primary px-5 py-7 text-primary-foreground shadow-[0_18px_60px_oklch(0.69_0.19_142/12%)] sm:px-8 sm:py-9">
          <div className="absolute -bottom-16 -right-10 h-44 w-44 rounded-full bg-white/10" />
          <div className="absolute -bottom-20 right-24 h-36 w-36 rounded-full border-[18px] border-white/10" />
          <img
            src="/assets/sacli-banner.svg"
            alt=""
            className="pointer-events-none absolute bottom-0 right-0 hidden h-[92%] w-[48%] object-contain object-bottom opacity-90 md:block"
          />
          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-semibold text-white">
                <Sparkles className="h-3.5 w-3.5" />
                Fast, automatic, and accurate
              </div>
              <h2 className="text-3xl font-bold leading-[1.08] tracking-tight text-white sm:text-4xl lg:text-[2.75rem]">
                Your print job, ready for the queue.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/80 sm:text-base">
                Upload your documents and get a clear price estimate before submitting.
              </p>
            </div>
          </div>
        </section>

        {recentOrder && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/15 bg-primary/[0.04] px-4 py-3.5 text-sm">
            <div className="text-foreground">
              Have a recent ticket? View live status for{" "}
              <span className="font-semibold">Queue #{recentOrder.queueNumber}</span>.
            </div>
            <Link
              to="/status/$token"
              params={{ token: recentOrder.statusToken }}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Track order <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {!config.backendConfigured && (
          <Alert className="border-amber-500/50 bg-amber-500/10 text-amber-950 dark:text-amber-100">
            <PauseCircle className="h-4 w-4" />
            <AlertTitle>Local preview mode (backend key missing)</AlertTitle>
            <AlertDescription>
              <code>SUPABASE_SERVICE_ROLE_KEY</code> is not set in local <code>.env</code>. You can
              test file analysis and pricing estimates here; add the key locally or push to Lovable
              Cloud to enable order submission.
            </AlertDescription>
          </Alert>
        )}

        {!config.settings.queueOpen && (
          <Alert className="border-amber-500/50 bg-amber-500/10 text-amber-950 dark:text-amber-100">
            <PauseCircle className="h-4 w-4" />
            <AlertTitle>Queue is temporarily paused</AlertTitle>
            <AlertDescription>
              The print shop is not accepting new submissions right now. You can still preview file
              estimates below and submit once the queue reopens.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-5 lg:grid-cols-[1.35fr_0.85fr] lg:items-start">
          <div className="space-y-4">
            <Card className="overflow-hidden rounded-[1.35rem] border-border/80 shadow-[0_12px_36px_oklch(0.28_0.03_245/7%)]">
              <CardHeader className="border-b border-border/60 pb-4">
                <div className="mb-1 flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
                  1
                </div>
                <CardTitle className="text-lg">Upload your files</CardTitle>
                <CardDescription className="leading-5">
                  Each page is scanned in your browser for paper size and ink coverage before
                  uploading.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FileUploadZone
                  maxFileSizeBytes={config.settings.maxFileSizeBytes}
                  disabled={isSubmitting}
                  onFilesAccepted={handleFilesAccepted}
                />
                <AnalyzedFileList
                  items={files}
                  rates={config.rates}
                  disabled={isSubmitting}
                  onCopiesChange={handleCopiesChange}
                  onRemove={handleRemoveFile}
                  onRetry={handleRetryFile}
                />
              </CardContent>
            </Card>

            <RateScheduleCard
              rates={config.rates}
              colorThresholdPercent={config.settings.colorThresholdPercent}
            />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 lg:sticky lg:top-24">
            <div className="rounded-[1.35rem] [&_[data-slot=card]]:rounded-[1.35rem]">
              <PriceSummaryCard files={readyFiles} rates={config.rates} isAnalyzing={isAnalyzing} />
            </div>

            <Card className="rounded-[1.35rem] border-border/80 shadow-[0_12px_36px_oklch(0.28_0.03_245/7%)]">
              <CardHeader className="border-b border-border/60 pb-4">
                <div className="mb-1 flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
                  2
                </div>
                <CardTitle className="text-lg">Your details</CardTitle>
                <CardDescription className="leading-5">
                  Enter at least your <strong>name</strong> or <strong>student ID</strong> so staff
                  can call your order.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="student-name">Student Name</Label>
                    <Input
                      id="student-name"
                      placeholder="e.g. Maria Santos"
                      value={studentName}
                      maxLength={120}
                      disabled={isSubmitting}
                      onChange={(e) => setStudentName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="student-id">Student ID</Label>
                    <Input
                      id="student-id"
                      placeholder="e.g. 2024-01482"
                      value={studentId}
                      maxLength={60}
                      disabled={isSubmitting}
                      onChange={(e) => setStudentId(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="section">
                      Section / Course{" "}
                      <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="section"
                      placeholder="e.g. BSCS 3A"
                      value={section}
                      maxLength={80}
                      disabled={isSubmitting}
                      onChange={(e) => setSection(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="contact">
                      Contact{" "}
                      <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="contact"
                      placeholder="Phone, email, or Messenger"
                      value={contact}
                      maxLength={120}
                      disabled={isSubmitting}
                      onChange={(e) => setContact(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="notes">
                    Print Instructions{" "}
                    <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  <Textarea
                    id="notes"
                    rows={2}
                    placeholder="e.g. Staple top-left, back-to-back if possible"
                    value={notes}
                    maxLength={500}
                    disabled={isSubmitting}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="h-11 w-full rounded-full text-sm font-bold shadow-[0_10px_28px_oklch(0.69_0.19_142/18%)]"
                  disabled={!canSubmit}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {uploadProgressText || "Submitting…"}
                    </>
                  ) : !config.backendConfigured ? (
                    "Backend key required to submit"
                  ) : !config.settings.queueOpen ? (
                    "Queue is Paused"
                  ) : (
                    "Submit Print Order"
                  )}
                </Button>

                {!hasIdentity && readyFiles.length > 0 && (
                  <p className="text-center text-xs text-muted-foreground">
                    Enter either a student name or student ID above to submit.
                  </p>
                )}

                <div className="flex items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Files stay private to print shop staff and auto-expire.</span>
                </div>
              </CardContent>
            </Card>
          </form>
        </div>
      </main>
    </div>
  );
}
