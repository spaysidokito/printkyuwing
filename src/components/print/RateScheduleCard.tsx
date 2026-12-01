import { useState } from "react";
import { ChevronDown, ChevronUp, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  formatCurrency,
  PAPER_SIZES,
  PAPER_SIZE_LABELS,
  PRINT_TYPES,
  PRINT_TYPE_LABELS,
  type PrintRate,
} from "@/lib/print-types";

interface RateScheduleCardProps {
  rates: PrintRate[];
  colorThresholdPercent: number;
}

export function RateScheduleCard({ rates, colorThresholdPercent }: RateScheduleCardProps) {
  const [open, setOpen] = useState(false);

  const findRate = (printType: string, paperSize: string) => {
    const match = rates.find((r) => r.print_type === printType && r.paper_size === paperSize);
    return match ? formatCurrency(match.price_per_page) : "—";
  };

  return (
    <div className="rounded-xl border border-border bg-card shadow-2xs">
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((v) => !v)}
        className="flex h-auto w-full items-center justify-between px-4 py-3 text-left hover:bg-accent/30"
      >
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium text-foreground">
            Per-page rates &amp; color rules
          </span>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
      </Button>

      {open && (
        <div className="border-t border-border px-4 py-3 text-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-1.5 pr-3 font-medium">Type</th>
                  {PAPER_SIZES.map((size) => (
                    <th key={size} className="py-1.5 px-2 text-right font-medium">
                      {PAPER_SIZE_LABELS[size]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {PRINT_TYPES.map((type) => (
                  <tr key={type}>
                    <td className="py-2 pr-3 font-medium text-foreground">
                      {PRINT_TYPE_LABELS[type]}
                    </td>
                    {PAPER_SIZES.map((size) => (
                      <td key={size} className="py-2 px-2 text-right tabular-nums text-foreground">
                        {findRate(type, size)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2.5 text-muted-foreground">
            Pages with almost no colored pixels (≤ 0.2%) count as <strong>B&amp;W</strong>. Light
            color below <strong>{colorThresholdPercent}%</strong> ink area counts as{" "}
            <strong>Colored (S)</strong>; <strong>{colorThresholdPercent}%</strong> or higher counts
            as <strong>Colored (L)</strong>.
          </p>
        </div>
      )}
    </div>
  );
}
