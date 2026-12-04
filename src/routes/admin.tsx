import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Calculator,
  History,
  Loader2,
  LogOut,
  MonitorPlay,
  PauseCircle,
  QrCode,
  RefreshCw,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { AdminHistoryTab } from "@/components/admin/AdminHistoryTab";
import { AdminCalculatorTab } from "@/components/admin/AdminCalculatorTab";
import { AdminPricesSettingsTab } from "@/components/admin/AdminPricesSettingsTab";
import { AdminQrTab } from "@/components/admin/AdminQrTab";
import { AdminQueueTab } from "@/components/admin/AdminQueueTab";
import { AdminSignInCard } from "@/components/admin/AdminSignInCard";
import { OrderEditorDialog } from "@/components/admin/OrderEditorDialog";
import { ReceiptBody, ReceiptDialog } from "@/components/admin/ReceiptDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getAdminSessionStatusFn, signOutAdminFn } from "@/lib/admin-session.functions";
import {
  getAdminDashboardDataFn,
  deleteAdminOrderFn,
  resetAdminPrintDataFn,
  updateAdminOrderStatusFn,
} from "@/lib/print.functions";
import type { AdminOrder, AdminSessionStatus } from "@/lib/print-types";

export const Route = createFileRoute("/admin")({
  loader: () => getAdminSessionStatusFn(),
  head: () => ({
    meta: [
      { title: "SACLI Printing Assistant — Staff Admin" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminWorkspacePage,
});

function AdminWorkspacePage() {
  const initialSession = Route.useLoaderData();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("queue");
  const [editingOrder, setEditingOrder] = useState<AdminOrder | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<AdminOrder | null>(null);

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
    refetch: refetchDashboard,
  } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: () => getAdminDashboardDataFn(),
    enabled: sessionStatus.authenticated,
    refetchInterval: 15_000, // Increased from 8s to 15s for better performance
    staleTime: 10_000, // Data considered fresh for 10s
  });

  const handleSignedIn = () => {
    void refetchSession();
    void queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
  };

  const handleSignOut = async () => {
    await signOutAdminFn();
    queryClient.removeQueries({ queryKey: ["admin-dashboard"] });
    await refetchSession();
    toast.success("Signed out.");
  };

  const handleDeleteOrder = async (orderId: string) => {
    try {
      await deleteAdminOrderFn({ data: { orderId } });
      toast.success("Order deleted successfully.");
      await refetchDashboard();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete order.");
    }
  };

  const handleResetPrintData = async () => {
    const result = await resetAdminPrintDataFn();
    await refetchDashboard();
    return result;
  };

  const handleTogglePayment = async (orderId: string, isPaid: boolean) => {
    try {
      await updateAdminOrderStatusFn({ data: { orderId, isPaid } });
      toast.success(isPaid ? "Marked as paid." : "Marked as unpaid.");
      await refetchDashboard();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update payment status.");
    }
  };

  if (!sessionStatus.authenticated) {
    return <AdminSignInCard sessionStatus={sessionStatus} onSignedIn={handleSignedIn} />;
  }

  const activeCount =
    dashboard?.orders.filter((o) => ["waiting", "printing", "ready"].includes(o.status)).length ??
    0;

  return (
    <>
      {receiptOrder && dashboard && (
        <div className="hidden p-8 print:block">
          <div className="mx-auto max-w-xs">
            <ReceiptBody order={receiptOrder} shopName={dashboard.settings.shopName} />
          </div>
        </div>
      )}

      <div className={`min-h-screen bg-background ${receiptOrder ? "print:hidden" : ""}`}>
        <header className="no-print border-b border-border bg-card/85 backdrop-blur-xs">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-3">
              <img src="/assets/sacli-logo.svg" alt="" className="h-9 w-9 rounded-xl" />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-bold text-foreground sm:text-lg">
                    SACLI Printing Assistant
                  </h1>
                  <Badge variant="secondary" className="rounded-full px-2 py-0 text-[10px]">
                    Admin
                  </Badge>
                  {dashboard && !dashboard.settings.queueOpen && (
                    <Badge
                      variant="outline"
                      className="border-amber-500/40 bg-amber-500/10 text-amber-800"
                    >
                      <PauseCircle className="mr-1 h-3 w-3" />
                      Paused
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Queue operations, pricing calculator &amp; daily summary
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <Link to="/display">
                  <MonitorPlay className="mr-1.5 h-3.5 w-3.5" />
                  Display
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm" className="rounded-full">
                <Link to="/">
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Student View
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => void refetchDashboard()}
                disabled={isFetching}
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => void handleSignOut()}
              >
                <LogOut className="mr-1.5 h-3.5 w-3.5" />
                Sign out
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading print queue…
            </div>
          ) : error || !dashboard ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-center text-sm text-destructive">
              {error instanceof Error ? error.message : "Could not load admin dashboard."}
            </div>
          ) : (
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <section className="relative isolate overflow-hidden rounded-[1.5rem] bg-primary px-5 py-5 text-primary-foreground shadow-[0_14px_40px_oklch(0.69_0.19_142/14%)] sm:px-7 sm:py-6">
                <img
                  src="/assets/sacli-banner.svg"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 z-0 hidden h-full w-[48%] object-cover object-right opacity-90 md:block"
                />
                <div className="absolute -right-10 -top-20 z-0 h-48 w-48 rounded-full border-[24px] border-white/10" />
                <div className="relative z-10 max-w-[62%] sm:max-w-[58%]">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/75">
                    SACLI print desk
                  </p>
                  <h2 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
                    Everything in one place.
                  </h2>
                  <p className="mt-1.5 text-sm leading-5 text-white/80">
                    Keep orders moving, review activity, and manage your print shop.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-medium text-white">
                      {activeCount} active {activeCount === 1 ? "order" : "orders"}
                    </span>
                    <span className="rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-medium text-white">
                      {dashboard.settings.queueOpen ? "Accepting orders" : "Queue paused"}
                    </span>
                  </div>
                </div>
              </section>

              <TabsList className="no-print flex h-auto w-full flex-wrap justify-start gap-1 rounded-xl bg-card p-1.5 shadow-sm">
                <TabsTrigger value="queue" className="gap-1.5 rounded-lg">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Queue
                  {activeCount > 0 && (
                    <Badge
                      variant="secondary"
                      className="ml-1 px-1.5 py-0 text-[11px] tabular-nums"
                    >
                      {activeCount}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="history" className="gap-1.5 rounded-lg">
                  <History className="h-3.5 w-3.5" />
                  History
                </TabsTrigger>
                <TabsTrigger value="calculator" className="gap-1.5 rounded-lg">
                  <Calculator className="h-3.5 w-3.5" />
                  Calculator
                </TabsTrigger>
                <TabsTrigger value="settings" className="gap-1.5 rounded-lg">
                  <Settings className="h-3.5 w-3.5" />
                  Prices &amp; Settings
                </TabsTrigger>
                <TabsTrigger value="qr" className="gap-1.5 rounded-lg">
                  <QrCode className="h-3.5 w-3.5" />
                  QR Poster
                </TabsTrigger>
              </TabsList>

              <TabsContent value="queue">
                <AdminQueueTab
                  orders={dashboard.orders}
                  onRefresh={() => void refetchDashboard()}
                  onEditOrder={setEditingOrder}
                  onPrintReceipt={setReceiptOrder}
                />
              </TabsContent>

              <TabsContent value="history">
                <AdminHistoryTab
                  orders={dashboard.orders}
                  queueOpen={dashboard.settings.queueOpen}
                  onEditOrder={setEditingOrder}
                  onDeleteOrder={handleDeleteOrder}
                  onTogglePayment={handleTogglePayment}
                  onResetData={handleResetPrintData}
                />
              </TabsContent>

              <TabsContent value="calculator">
                <AdminCalculatorTab />
              </TabsContent>

              <TabsContent value="settings">
                <AdminPricesSettingsTab
                  rates={dashboard.rates}
                  settings={dashboard.settings}
                  onUpdated={() => void refetchDashboard()}
                />
              </TabsContent>

              <TabsContent value="qr">
                <AdminQrTab shopName={dashboard.settings.shopName} />
              </TabsContent>
            </Tabs>
          )}
        </main>
      </div>

      {dashboard && (
        <>
          <OrderEditorDialog
            order={editingOrder}
            rates={dashboard.rates}
            open={editingOrder !== null}
            onOpenChange={(open) => {
              if (!open) setEditingOrder(null);
            }}
            onSaved={() => void refetchDashboard()}
          />
          <ReceiptDialog
            order={receiptOrder}
            shopName={dashboard.settings.shopName}
            open={receiptOrder !== null}
            onOpenChange={(open) => {
              if (!open) setReceiptOrder(null);
            }}
          />
        </>
      )}
    </>
  );
}
