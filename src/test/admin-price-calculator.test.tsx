import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AdminCalculatorTab } from "@/components/admin/AdminCalculatorTab";

describe("AdminCalculatorTab", () => {
  it("performs arithmetic and adds completed calculations to history", () => {
    render(<AdminCalculatorTab />);

    fireEvent.click(screen.getByRole("button", { name: "2" }));
    fireEvent.click(screen.getByRole("button", { name: "+" }));
    fireEvent.click(screen.getByRole("button", { name: "3" }));
    fireEvent.click(screen.getByRole("button", { name: "=" }));

    expect(screen.getByLabelText("Calculator display")).toHaveTextContent("5");
    const history = within(screen.getByRole("list"));
    expect(history.getByText("2 + 3 =")).toBeInTheDocument();
    expect(history.getByText("5")).toBeInTheDocument();
  });

  it("supports clear entry and memory recall", () => {
    render(<AdminCalculatorTab />);

    fireEvent.click(screen.getByRole("button", { name: "8" }));
    fireEvent.click(screen.getByRole("button", { name: "Store in memory" }));
    fireEvent.click(screen.getByRole("button", { name: "C" }));
    fireEvent.click(screen.getByRole("button", { name: "Recall memory" }));

    expect(screen.getByLabelText("Calculator display")).toHaveTextContent("8");
  });

  it("handles keyboard digits, operators, and equals", () => {
    render(<AdminCalculatorTab />);

    for (const key of ["4", "+", "6", "Enter"]) {
      fireEvent.keyDown(document, { key });
    }

    expect(screen.getByLabelText("Calculator display")).toHaveTextContent("10");
  });

  it("shows a clear error for division by zero and recovers on a new number", () => {
    render(<AdminCalculatorTab />);

    fireEvent.click(screen.getByRole("button", { name: "8" }));
    fireEvent.click(screen.getByRole("button", { name: "÷" }));
    fireEvent.click(screen.getByRole("button", { name: "0" }));
    fireEvent.click(screen.getByRole("button", { name: "=" }));
    expect(screen.getByLabelText("Calculator display")).toHaveTextContent("Cannot divide by zero");

    fireEvent.click(screen.getByRole("button", { name: "7" }));
    expect(screen.getByLabelText("Calculator display")).toHaveTextContent("7");
  });
});
