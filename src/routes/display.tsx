import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Loader2,
  MonitorPlay,
  PauseCircle,
  Printer,
  RefreshCw,
} from "lucide-react";
import { AdminSignInCard } from "@/components/admin/AdminSignInCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getAdminSessionStatusFn } from "@/lib/admin-session.functions";
import { getAdminDashboardDataFn } from "@/lib/print.functions";
import {
  ORDER_STATUS_LABELS,
  type AdminSessionStatus,
  type OrderStatus,
} from "@/lib/print-types";

const activeStatuses: OrderStatus[] = ["waiting", "printing", "ready"];

function getStatusStyles(status: OrderStatus): string {
  switch (status) {
    case "waiting":
      return "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200";
    case "printing":
      return "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200";
    case "ready":
      return "border-primary/25 bg-primary/10 text-primary";
    case "done":
      return "border-border bg-muted text-muted-foreground";
    case "cancelled":
      return "border-destructive/30 bg-destructive/10 text-destructive";
  }
}

export const Route = createFileRoute("/display")({
  loader: () => getAdminSessionStatusFn(),
  head: () => ({
    meta: [
      { title: "Live Queue Display — SACLI Printing Assistant" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: QueueDisplayPage,
});

function QueueDisplayPage() {
  const initialSession = Route.useLoaderData();
  const queryClient = useQueryClient();
  const [intakeUrl, setIntakeUrl] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrError, setQrError] = useState("");

  const { data: sessionStatus, refetch: refetchSession } = useQuery<AdminSessionStatus>({
    queryKey: ["admin-session-status"],
    queryFn: () => getAdminSessionStatusFn(),
    initialData: initialSession,
  });

  const {
    data: dashboard,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: () => getAdminDashboardDataFn(),
    enabled: sessionStatus.authenticated,
    refetchInterval: 15_000,
    staleTime: 10_000,
  });

  useEffect(() => {
    setIntakeUrl(window.location.origin);
  }, []);

  useEffect(() => {
    if (!intakeUrl) return;
    let cancelled = false;
    setQrError("");
    void QRCode.toDataURL(intakeUrl, {
      width: 480,
      margin: 2,
      color: { dark: "#203528", light: "#FFFFFF" },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setQrError(error instanceof Error ? error.message : "Could not create the intake QR code.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [intakeUrl]);

  const activeOrders = useMemo(
    () =>
      (dashboard?.orders ?? [])
        .filter((order) => activeStatuses.includes(order.status))
        .sort((a, b) => a.queuePosition - b.queuePosition || a.queueNumber - b.queueNumber),
    [dashboard?.orders],
  );

  const handleSignedIn = () => {
    void refetchSession();
    void queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
  };

  if (!sessionStatus.authenticated) {
    return <AdminSignInCard sessionStatus={sessionStatus} onSignedIn={handleSignedIn} />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="z-20 border-b border-border/80 bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-screen-2xl items-center justify-between gap-3 px-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <img src="/assets/sacli-logo.svg" alt="" className="h-10 w-10 rounded-xl" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground sm:text-base">
                SACLI Printing Assistant
              </p>
              <p className="text-[11px] font-medium text-muted-foreground">Live queue display</p>
            </div>
            <Badge variant="secondary" className="hidden rounded-full sm:inline-flex">
              <MonitorPlay className="mr-1 h-3 w-3" />
              Display
            </Badge>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="rounded-full">
              <Link to="/admin">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                <span className="hidden sm:inline">Admin</span>
                <span className="sm:hidden">Back</span>
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => void refetch()}
              disabled={isFetching}
              aria-label="Refresh live queue"
            >
              <RefreshCw className={`h-4 w-4 sm:mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-screen-2xl flex-1 lg:grid-cols-2">
        <section className="flex min-h-[640px] flex-col items-center justify-center overflow-hidden bg-secondary/35 px-5 py-10 sm:px-10 lg:min-h-[calc(100vh-4rem)]">
          <div className="w-full max-w-md">
            <div className="relative isolate overflow-hidden rounded-[1.5rem] bg-primary px-5 py-5 text-white shadow-[0_14px_40px_oklch(0.69_0.19_142/14%)] sm:px-6 sm:py-6">
              <img
                src="/assets/sacli-banner.svg"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 z-0 h-full w-[58%] object-cover object-right opacity-75"
              />
              <div className="absolute inset-0 z-0 bg-gradient-to-r from-primary via-primary/95 to-primary/45" />
              <div className="relative z-10">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/75">
                  Welcome to SACLI
                </p>
                <h1 className="mt-1 max-w-[85%] text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
                  Scan to start your print order
                </h1>
                <p className="mt-2 max-w-[80%] text-sm leading-5 text-white/90">
                  Upload your documents and get an instant estimate from your phone.
                </p>
              </div>
            </div>

            <Card className="mt-5 overflow-hidden rounded-[1.75rem] border-white/80 bg-card shadow-[0_20px_60px_oklch(0.25_0.035_245/18%)]">
              <CardContent className="flex flex-col items-center px-6 py-7 text-center sm:px-8">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Printer className="h-5 w-5" />
                </div>
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR code to open the student print order page"
                    className="h-60 w-60 rounded-2xl border border-border/70 bg-white p-3 sm:h-64 sm:w-64"
                  />
                ) : qrError ? (
                  <p role="alert" className="max-w-xs rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    {qrError}
                  </p>
                ) : (
                  <div className="flex h-60 w-60 items-center justify-center rounded-2xl bg-muted">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  </div>
                )}
                <p className="mt-4 text-sm font-semibold text-foreground">Open the camera app to scan</p>
                <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{intakeUrl}</p>
                {dashboard && (
                  <Badge
                    variant="outline"
                    className={
                      dashboard.settings.queueOpen
                        ? "mt-4 rounded-full border-primary/25 bg-primary/10 text-primary"
                        : "mt-4 rounded-full border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                    }
                  >
                    {dashboard.settings.queueOpen ? (
                      <CheckCircle2 className="mr-1 h-3 w-3" />
                    ) : (
                      <PauseCircle className="mr-1 h-3 w-3" />
                    )}
                    {dashboard.settings.queueOpen ? "Accepting orders" : "Queue paused"}
                  </Badge>
                )}
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="flex min-h-[640px] flex-col border-t border-border/70 bg-background px-5 py-8 sm:px-8 lg:min-h-[calc(100vh-4rem)] lg:border-l lg:border-t-0 lg:px-10 lg:py-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                Print shop status
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Live queue
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Orders update automatically every 15 seconds.
              </p>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-card px-4 py-2.5 text-right shadow-sm">
              <p className="text-2xl font-bold tabular-nums text-primary">{activeOrders.length}</p>
              <p className="text-[11px] font-medium text-muted-foreground">active orders</p>
            </div>
          </div>

          {isLoading ? (
            <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading live queue…
            </div>
          ) : error || !dashboard ? (
            <div
              role="alert"
              className="mt-6 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive"
            >
              {error instanceof Error ? error.message : "Could not load the live queue."}
            </div>
          ) : activeOrders.length === 0 ? (
            <Card className="mt-6 flex flex-1 items-center justify-center rounded-[1.5rem] border-border/80 bg-card shadow-sm">
              <CardContent className="flex flex-col items-center px-6 py-12 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">The queue is clear</h3>
                <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                  New orders will appear here as soon as students submit them.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div
              className="mt-6 flex-1 space-y-3 overflow-y-auto pb-2"
              role="region"
              aria-label="Active print orders"
              aria-live="polite"
            >
              {activeOrders.map((order, index) => (
                <Card
                  key={order.id}
                  className={`overflow-hidden rounded-2xl border-border/80 shadow-sm ${
                    order.status === "printing" ? "border-primary/35 bg-primary/[0.035]" : "bg-card"
                  }`}
                >
                  <CardContent className="flex items-center gap-4 px-4 py-4 sm:px-5">
                    <div className="flex h-14 w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-secondary/70">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Ticket
                      </span>
                      <span className="text-xl font-bold tabular-nums text-foreground">
                        #{order.queueNumber}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold text-foreground">
                        {order.studentName?.trim() || "Student"}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        {order.status === "printing" ? (
                          <Printer className="h-3 w-3" />
                        ) : (
                          <Clock3 className="h-3 w-3" />
                        )}
                        {order.status === "printing" ? "Currently printing" : `Position ${index + 1}`}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={`shrink-0 rounded-full px-3 py-1 ${getStatusStyles(order.status)}`}
                    >
                      {ORDER_STATUS_LABELS[order.status]}
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <div className="mt-5 flex items-center justify-between border-t border-border/70 pt-4 text-xs text-muted-foreground">
            <span>Thank you for choosing SACLI Printing Assistant.</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
              Live
            </span>
          </div>
        </section>
      </main>
    </div>
  );
}
