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
      <Card className="border-border shadow-2xs">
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
              <Input id="qr-url" value={url} onChange={(e) => setUrl(e.target.value)} />
              <Button type="button" variant="outline" onClick={handleCopy}>
                <Copy className="mr-1.5 h-4 w-4" />
                Copy
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center rounded-xl border border-border bg-white p-6 text-center text-slate-900">
            <p className="text-lg font-bold tracking-tight">{shopName}</p>
            <p className="mt-1 text-xs text-slate-600">
              Scan to upload files &amp; join the print queue
            </p>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`QR code for ${shopName}`}
                className="my-4 h-56 w-56 rounded-md"
              />
            )}
            <p className="break-all font-mono text-xs text-slate-700">{url}</p>
          </div>

          <div className="no-print flex flex-wrap justify-center gap-2">
            {qrDataUrl && (
              <Button asChild variant="outline">
                <a href={qrDataUrl} download="printqueue-qr.png">
                  <Download className="mr-2 h-4 w-4" />
                  Download PNG
                </a>
              </Button>
            )}
            <Button type="button" onClick={() => window.print()}>
              <Printer className="mr-2 h-4 w-4" />
              Print Poster
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
