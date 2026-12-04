import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AdminQrTabProps {
  shopName: string;
}

export function AdminQrTab({ shopName }: AdminQrTabProps) {
  const [url, setUrl] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setUrl(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (!url.trim()) return;
    let cancelled = false;
    void QRCode.toDataURL(url.trim(), { width: 420, margin: 2 }).then((dataUrl) => {
      if (!cancelled) setQrDataUrl(dataUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Public link copied!");
    } catch {
      toast.error("Copy the URL from the field.");
    }
  };

  return (
    <div className="mx-auto max-w-xl">
      <Card className="overflow-hidden rounded-2xl border-border/80 shadow-sm">
        <CardHeader className="no-print">
          <CardTitle className="text-base">Counter QR Poster</CardTitle>
          <CardDescription>
            Students scan this code to upload files, see instant pricing, and get their queue
            number.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="no-print space-y-1.5">
            <Label htmlFor="qr-url">Student Intake URL</Label>
            <div className="flex gap-2">
              <Input
                id="qr-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="rounded-xl"
              />
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                onClick={handleCopy}
              >
                <Copy className="mr-1.5 h-4 w-4" />
                Copy
              </Button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-white text-center text-slate-900 shadow-sm">
            <div className="relative flex min-h-28 flex-col justify-center overflow-hidden bg-primary px-5 py-5 text-left text-white">
              <img
                src="/assets/sacli-banner.svg"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 h-full w-[55%] object-cover object-right opacity-90"
              />
              <p className="relative z-10 text-xs font-semibold uppercase tracking-[0.16em] text-white/75">
                SACLI Printing Assistant
              </p>
              <p className="relative z-10 mt-1 max-w-[55%] text-lg font-bold leading-tight">
                Your documents, ready to print.
              </p>
            </div>
            <div className="flex flex-col items-center px-6 py-5">
              <p className="text-sm font-semibold tracking-tight">{shopName}</p>
              <p className="mt-1 text-xs text-slate-600">
                Scan to upload files &amp; join the print queue
              </p>
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR code for ${shopName}`}
                  className="my-4 h-56 w-56 rounded-xl border border-slate-100 p-2"
                />
              )}
              <p className="break-all font-mono text-xs text-slate-700">{url}</p>
            </div>
          </div>

          <div className="no-print flex flex-wrap justify-center gap-2">
            {qrDataUrl && (
              <Button asChild variant="outline" className="rounded-full">
                <a href={qrDataUrl} download="sacli-printing-qr.png">
                  <Download className="mr-2 h-4 w-4" />
                  Download PNG
                </a>
              </Button>
            )}
            <Button type="button" className="rounded-full" onClick={() => window.print()}>
              <Printer className="mr-2 h-4 w-4" />
              Print Poster
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
