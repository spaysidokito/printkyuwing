import { useEffect, useState } from "react";
import { CircleDollarSign, Loader2, Save, Store, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  runAdminRetentionCleanupFn,
  updateAdminPricesFn,
  updateAdminSettingsFn,
} from "@/lib/print.functions";
import {
  PAPER_SIZES,
  PAPER_SIZE_LABELS,
  PRINT_TYPES,
  PRINT_TYPE_LABELS,
  type AdminPrintSettings,
  type PricedPaperSize,
  type PrintRate,
  type PrintType,
} from "@/lib/print-types";

interface AdminPricesSettingsTabProps {
  rates: PrintRate[];
  settings: AdminPrintSettings;
  onUpdated: () => void;
}

export function AdminPricesSettingsTab({
  rates,
  settings,
  onUpdated,
}: AdminPricesSettingsTabProps) {
  const [rateDraft, setRateDraft] = useState<Record<string, string>>({});
  const [shopName, setShopName] = useState(settings.shopName);
  const [queueOpen, setQueueOpen] = useState(settings.queueOpen);
  const [maxFileMb, setMaxFileMb] = useState(
    String(Math.round(settings.maxFileSizeBytes / (1024 * 1024))),
  );
  const [colorThreshold, setColorThreshold] = useState(String(settings.colorThresholdPercent));
  const [retentionDays, setRetentionDays] = useState(String(settings.fileRetentionDays));
  const [savingRates, setSavingRates] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [cleaningUp, setCleaningUp] = useState(false);

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const rate of rates) {
      map[`${rate.print_type}:${rate.paper_size}`] = String(rate.price_per_page);
    }
    setRateDraft(map);
  }, [rates]);

  useEffect(() => {
    setShopName(settings.shopName);
    setQueueOpen(settings.queueOpen);
    setMaxFileMb(String(Math.round(settings.maxFileSizeBytes / (1024 * 1024))));
    setColorThreshold(String(settings.colorThresholdPercent));
    setRetentionDays(String(settings.fileRetentionDays));
  }, [settings]);

  const handleSaveRates = async () => {
    try {
      setSavingRates(true);
      const nextRates: PrintRate[] = [];
      for (const printType of PRINT_TYPES) {
        for (const paperSize of PAPER_SIZES) {
          const val = Number.parseFloat(rateDraft[`${printType}:${paperSize}`] ?? "");
          if (Number.isNaN(val) || val < 0) {
            toast.error(
              `Enter a valid price for ${PRINT_TYPE_LABELS[printType]} (${PAPER_SIZE_LABELS[paperSize]}).`,
            );
            return;
          }
          nextRates.push({
            print_type: printType as PrintType,
            paper_size: paperSize as PricedPaperSize,
            price_per_page: val,
          });
        }
      }
      await updateAdminPricesFn({ data: { rates: nextRates } });
      toast.success("Per-page rates updated.");
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update rates.");
    } finally {
      setSavingRates(false);
    }
  };

  const handleSaveSettings = async () => {
    const mb = Number.parseInt(maxFileMb, 10);
    const threshold = Number.parseFloat(colorThreshold);
    const retention = Number.parseInt(retentionDays, 10);

    if (Number.isNaN(mb) || mb < 1 || mb > 200) {
      toast.error("Max file size must be between 1 and 200 MB.");
      return;
    }
    if (Number.isNaN(threshold) || threshold < 0.1 || threshold > 100) {
      toast.error("Color threshold must be between 0.1% and 100%.");
      return;
    }
    if (Number.isNaN(retention) || retention < 1 || retention > 365) {
      toast.error("Retention days must be between 1 and 365.");
      return;
    }

    try {
      setSavingSettings(true);
      await updateAdminSettingsFn({
        data: {
          shopName: shopName.trim() || "SACLI Printing Assistant",
          queueOpen,
          maxFileSizeBytes: mb * 1024 * 1024,
          colorThresholdPercent: threshold,
          fileRetentionDays: retention,
        },
      });
      toast.success("Shop settings saved.");
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRunCleanup = async () => {
    try {
      setCleaningUp(true);
      const res = await runAdminRetentionCleanupFn();
      toast.success(
        `Cleanup complete: removed ${res.deletedFiles} expired file(s) and ${res.deletedRateLimits} old rate-limit record(s).`,
      );
      onUpdated();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not run retention cleanup.");
    } finally {
      setCleaningUp(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="overflow-hidden rounded-2xl border-border/80 shadow-sm">
        <CardHeader className="border-b border-border/60 pb-4">
          <CardTitle className="flex items-center gap-2.5 text-base">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <CircleDollarSign className="h-4 w-4" />
            </span>
            Per-Page Pricing (₱)
          </CardTitle>
          <CardDescription>
            Changes apply immediately to new estimates and admin order recalculations. Existing
            submitted orders keep their locked snapshot unless edited.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Print Type</th>
                  {PAPER_SIZES.map((size) => (
                    <th key={size} className="py-2 px-2 font-medium">
                      {PAPER_SIZE_LABELS[size]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {PRINT_TYPES.map((type) => (
                  <tr key={type}>
                    <td className="py-2.5 pr-3 font-medium text-foreground">
                      {PRINT_TYPE_LABELS[type]}
                    </td>
                    {PAPER_SIZES.map((size) => {
                      const key = `${type}:${size}`;
                      return (
                        <td key={key} className="py-2 px-1.5">
                          <Input
                            type="number"
                            step="0.25"
                            min="0"
                            value={rateDraft[key] ?? ""}
                            onChange={(e) =>
                              setRateDraft((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                            className="h-8 w-24 tabular-nums"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Button
            type="button"
            className="rounded-full"
            onClick={handleSaveRates}
            disabled={savingRates}
          >
            {savingRates ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save Rates
          </Button>
        </CardContent>
      </Card>

      <Card className="overflow-hidden rounded-2xl border-border/80 shadow-sm">
        <CardHeader className="border-b border-border/60 pb-4">
          <CardTitle className="flex items-center gap-2.5 text-base">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Store className="h-4 w-4" />
            </span>
            Shop &amp; Queue Controls
          </CardTitle>
          <CardDescription>
            Pause new intake anytime, adjust upload/color thresholds, or run file retention cleanup.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-primary/15 bg-primary/[0.04] px-3.5 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">Accepting New Orders</p>
              <p className="text-xs text-muted-foreground">
                Pause when printers are offline or closing soon.
              </p>
            </div>
            <Switch
              checked={queueOpen}
              onCheckedChange={setQueueOpen}
              aria-label="Toggle queue open"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="shop-name">Shop Name</Label>
            <Input
              id="shop-name"
              value={shopName}
              maxLength={80}
              onChange={(e) => setShopName(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="max-file-mb">Max File Size (MB)</Label>
              <Input
                id="max-file-mb"
                type="number"
                min={1}
                max={200}
                value={maxFileMb}
                onChange={(e) => setMaxFileMb(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="color-threshold">Color L Threshold (%)</Label>
              <Input
                id="color-threshold"
                type="number"
                step="0.5"
                min={0.1}
                max={100}
                value={colorThreshold}
                onChange={(e) => setColorThreshold(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="retention-days">File Retention (days)</Label>
              <Input
                id="retention-days"
                type="number"
                min={1}
                max={365}
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              className="rounded-full"
              onClick={handleSaveSettings}
              disabled={savingSettings}
            >
              {savingSettings ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Save Settings
            </Button>

            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={handleRunCleanup}
              disabled={cleaningUp}
            >
              {cleaningUp ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              Clean Expired Files
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
