import { useRef, useState, type DragEvent } from "react";
import { AlertTriangle, FileUp, Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  formatFileSize,
  normalizeIntakeFileMimeType,
  type IntakeFileMimeType,
} from "@/lib/print-types";

interface FileUploadZoneProps {
  maxFileSizeBytes: number;
  disabled?: boolean;
  onFilesAccepted: (files: Array<{ file: File; mimeType: IntakeFileMimeType }>) => void;
}

interface RejectedFileInfo {
  name: string;
  reason: string;
  tip?: string;
}

function getUnsupportedFormatTip(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (["odt", "rtf"].includes(ext)) {
    return "Export or Save As PDF from Word or Google Docs before uploading.";
  }
  if (["ppt", "pptx", "key"].includes(ext)) {
    return "Export your slides as PDF so page counts and colors stay accurate.";
  }
  if (["xls", "xlsx", "csv"].includes(ext)) {
    return "Print or export your spreadsheet to PDF first to lock page breaks.";
  }
  if (["jpg", "jpeg", "png", "heic", "heif", "webp", "bmp", "tiff"].includes(ext)) {
    return "Convert the image to PDF before uploading.";
  }
  return "Only PDF, DOC, and DOCX files are supported.";
}

export function FileUploadZone({
  maxFileSizeBytes,
  disabled = false,
  onFilesAccepted,
}: FileUploadZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [rejected, setRejected] = useState<RejectedFileInfo[]>([]);

  const handleFileList = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const accepted: Array<{ file: File; mimeType: IntakeFileMimeType }> = [];
    const errors: RejectedFileInfo[] = [];

    for (const file of Array.from(fileList)) {
      const mimeType = normalizeIntakeFileMimeType(file);
      if (!mimeType) {
        errors.push({
          name: file.name,
          reason: "Unsupported format",
          tip: getUnsupportedFormatTip(file.name),
        });
        continue;
      }

      if (file.size === 0) {
        errors.push({ name: file.name, reason: "File is empty (0 bytes)" });
        continue;
      }

      if (file.size > maxFileSizeBytes) {
        errors.push({
          name: file.name,
          reason: `Too large (${formatFileSize(file.size)} > ${formatFileSize(maxFileSizeBytes)} limit)`,
          tip: "Try compressing the file or splitting it into smaller batches.",
        });
        continue;
      }

      accepted.push({ file, mimeType });
    }

    setRejected(errors);
    if (accepted.length > 0) {
      onFilesAccepted(accepted);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    handleFileList(event.dataTransfer.files);
  };

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onClick={() => {
          if (!disabled) inputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-9 text-center transition-all duration-200 ${
          disabled
            ? "cursor-not-allowed border-border/60 bg-muted/40 opacity-60"
            : isDragging
              ? "cursor-pointer border-primary bg-primary/10 shadow-[0_12px_36px_oklch(0.69_0.19_142/10%)]"
              : "cursor-pointer border-primary/20 bg-gradient-to-b from-primary/[0.035] to-transparent hover:border-primary/50 hover:bg-primary/[0.055]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          disabled={disabled}
          className="hidden"
          onChange={(e) => {
            handleFileList(e.target.files);
            e.target.value = "";
          }}
        />
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/10 bg-primary/[0.08] text-primary shadow-[0_8px_24px_oklch(0.69_0.19_142/8%)]">
          <FileUp className="h-6 w-6" />
        </div>
        <p className="text-base font-semibold text-foreground">Drop PDF or Word files here</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Supports <span className="font-medium text-foreground">PDF, DOC, DOCX</span> up to{" "}
          {formatFileSize(maxFileSizeBytes)} each
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Word files are converted to PDF before page and color analysis.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          className="mt-4"
          onClick={(e) => {
            e.stopPropagation();
            inputRef.current?.click();
          }}
        >
          Browse files
        </Button>
      </div>

      {rejected.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Some files could not be added</AlertTitle>
          <AlertDescription className="mt-1 space-y-1.5 text-xs sm:text-sm">
            {rejected.map((item) => (
              <div key={`${item.name}-${item.reason}`}>
                <span className="font-medium">{item.name}:</span> {item.reason}.{" "}
                {item.tip && <span className="opacity-90">{item.tip}</span>}
              </div>
            ))}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex items-start gap-2 rounded-lg border border-border/70 bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70" />
        <span>
          Have a Word (.docx), PowerPoint (.pptx), or Google Doc? Export or{" "}
          <strong>Save as PDF</strong> first so page count, paper size, and ink coverage match your
          printout.
        </span>
      </div>
    </div>
  );
}
