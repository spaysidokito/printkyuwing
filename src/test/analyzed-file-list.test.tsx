import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AnalyzedFileList, type QueuedClientFile } from "@/components/print/AnalyzedFileList";
import type { PrintRate } from "@/lib/print-types";

const rates: PrintRate[] = [{ print_type: "bw", paper_size: "a4", price_per_page: 2 }];

function makeFile(localId: string, name: string, copies: number): QueuedClientFile {
  return {
    localId,
    file: new File(["content"], name, { type: "application/pdf" }),
    mimeType: "application/pdf",
    status: "ready",
    progressCompleted: 1,
    progressTotal: 1,
    pages: [
      {
        pageNumber: 1,
        paperSize: "a4",
        printType: "bw",
        colorPercent: 0,
        confidence: 1,
      },
    ],
    copies,
    needsReview: false,
  };
}

describe("AnalyzedFileList copy controls", () => {
  it("updates the selected file quantity independently", () => {
    const onCopiesChange = vi.fn();
    render(
      <AnalyzedFileList
        items={[makeFile("first", "first.pdf", 1), makeFile("second", "second.pdf", 2)]}
        rates={rates}
        onCopiesChange={onCopiesChange}
        onRemove={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByRole("spinbutton", { name: "Copies for first.pdf" }), {
      target: { value: "4" },
    });
    expect(onCopiesChange).toHaveBeenLastCalledWith("first", 4);

    fireEvent.click(screen.getByRole("button", { name: "Increase copies for second.pdf" }));
    expect(onCopiesChange).toHaveBeenLastCalledWith("second", 3);
    expect(onCopiesChange).toHaveBeenCalledTimes(2);
  });
});
