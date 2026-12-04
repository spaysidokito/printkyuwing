import { useEffect, useReducer } from "react";
import { Calculator, History, MemoryStick } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Operator = "+" | "-" | "×" | "÷";
type Panel = "history" | "memory";

interface Calculation {
  expression: string;
  result: string;
}

interface CalculatorState {
  display: string;
  storedValue: number | null;
  operator: Operator | null;
  waitingForOperand: boolean;
  expression: string;
  history: Calculation[];
  memory: number | null;
  panel: Panel;
  hasError: boolean;
}

type CalculatorAction =
  | { type: "digit"; digit: string }
  | { type: "decimal" }
  | { type: "operator"; operator: Operator }
  | { type: "equals" }
  | { type: "percent" }
  | { type: "unary"; operation: "reciprocal" | "square" | "sqrt" }
  | { type: "sign" }
  | { type: "clear-entry" }
  | { type: "clear" }
  | { type: "backspace" }
  | { type: "memory"; operation: "clear" | "recall" | "add" | "subtract" | "store" }
  | { type: "panel"; panel: Panel };

const initialState: CalculatorState = {
  display: "0",
  storedValue: null,
  operator: null,
  waitingForOperand: true,
  expression: "",
  history: [],
  memory: null,
  panel: "history",
  hasError: false,
};

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "Error";
  if (Object.is(value, -0)) return "0";
  return String(Number(value.toPrecision(12)));
}

function calculate(left: number, right: number, operator: Operator): number {
  switch (operator) {
    case "+":
      return left + right;
    case "-":
      return left - right;
    case "×":
      return left * right;
    case "÷":
      return left / right;
  }
}

function calculatorReducer(state: CalculatorState, action: CalculatorAction): CalculatorState {
  if (action.type === "panel") return { ...state, panel: action.panel };
  if (action.type === "clear") {
    return { ...initialState, history: state.history, memory: state.memory, panel: state.panel };
  }
  if (action.type === "clear-entry") {
    return { ...state, display: "0", waitingForOperand: true, hasError: false };
  }
  if (action.type === "digit") {
    const display =
      state.hasError || state.waitingForOperand
        ? action.digit
        : state.display === "0"
          ? action.digit
          : state.display.length < 16
            ? state.display + action.digit
            : state.display;
    return {
      ...state,
      display,
      storedValue: state.hasError ? null : state.storedValue,
      operator: state.hasError ? null : state.operator,
      expression: state.hasError || !state.operator ? "" : state.expression,
      waitingForOperand: false,
      hasError: false,
    };
  }
  if (action.type === "decimal") {
    if (state.hasError) {
      return { ...state, display: "0.", waitingForOperand: false, hasError: false };
    }
    if (state.waitingForOperand) {
      return { ...state, display: "0.", waitingForOperand: false };
    }
    return state.display.includes(".") || state.display.includes("e")
      ? state
      : { ...state, display: `${state.display}.` };
  }
  if (action.type === "operator") {
    if (state.hasError) return state;
    const currentValue = Number(state.display);
    if (state.operator && state.storedValue !== null) {
      if (state.waitingForOperand) {
        return {
          ...state,
          operator: action.operator,
          expression: `${formatNumber(state.storedValue)} ${action.operator}`,
        };
      }
      const result = calculate(state.storedValue, currentValue, state.operator);
      if (!Number.isFinite(result)) {
        return { ...state, display: "Cannot divide by zero", hasError: true };
      }
      const formatted = formatNumber(result);
      return {
        ...state,
        display: formatted,
        storedValue: result,
        operator: action.operator,
        waitingForOperand: true,
        expression: `${formatted} ${action.operator}`,
      };
    }
    return {
      ...state,
      storedValue: currentValue,
      operator: action.operator,
      waitingForOperand: true,
      expression: `${state.display} ${action.operator}`,
    };
  }
  if (action.type === "equals") {
    if (state.hasError || !state.operator || state.storedValue === null) return state;
    const rightValue = Number(state.display);
    const result = calculate(state.storedValue, rightValue, state.operator);
    if (!Number.isFinite(result)) {
      return { ...state, display: "Cannot divide by zero", hasError: true };
    }
    const formatted = formatNumber(result);
    const expression = `${formatNumber(state.storedValue)} ${state.operator} ${formatNumber(
      rightValue,
    )} =`;
    return {
      ...state,
      display: formatted,
      storedValue: null,
      operator: null,
      waitingForOperand: true,
      expression,
      history: [{ expression, result: formatted }, ...state.history].slice(0, 20),
    };
  }
  if (action.type === "percent") {
    if (state.hasError) return state;
    const value = Number(state.display);
    const result =
      state.storedValue !== null && (state.operator === "+" || state.operator === "-")
        ? (state.storedValue * value) / 100
        : value / 100;
    return { ...state, display: formatNumber(result), waitingForOperand: false };
  }
  if (action.type === "unary") {
    if (state.hasError) return state;
    const value = Number(state.display);
    let result: number;
    switch (action.operation) {
      case "reciprocal":
        result = 1 / value;
        break;
      case "square":
        result = value * value;
        break;
      case "sqrt":
        result = Math.sqrt(value);
        break;
    }
    if (!Number.isFinite(result)) {
      return { ...state, display: "Invalid input", hasError: true };
    }
    return { ...state, display: formatNumber(result), waitingForOperand: true };
  }
  if (action.type === "sign") {
    if (state.hasError) return state;
    const value = Number(state.display);
    return { ...state, display: formatNumber(-value), waitingForOperand: false };
  }
  if (action.type === "backspace") {
    if (state.waitingForOperand || state.hasError) return state;
    const display = state.display.length > 1 ? state.display.slice(0, -1) : "0";
    return {
      ...state,
      display: display === "-" ? "0" : display,
      waitingForOperand: display === "0",
    };
  }
  if (action.type === "memory") {
    if (state.hasError && action.operation !== "clear" && action.operation !== "recall") {
      return state;
    }
    const value = Number(state.display);
    switch (action.operation) {
      case "clear":
        return { ...state, memory: null };
      case "recall":
        return state.memory === null
          ? state
          : { ...state, display: formatNumber(state.memory), waitingForOperand: true };
      case "add":
        return { ...state, memory: (state.memory ?? 0) + value };
      case "subtract":
        return { ...state, memory: (state.memory ?? 0) - value };
      case "store":
        return { ...state, memory: value };
    }
  }
  return state;
}

const keyClass = "h-12 rounded-md text-lg font-medium shadow-none sm:h-14";
const digitClass = `${keyClass} bg-card hover:bg-accent`;
const functionClass = `${keyClass} bg-muted/70 hover:bg-muted`;

export function AdminCalculatorTab() {
  const [state, dispatch] = useReducer(calculatorReducer, initialState);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (
        event.target instanceof HTMLElement &&
        event.target.matches("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }

      let action: CalculatorAction | null = null;
      if (/^[0-9]$/.test(event.key)) {
        action = { type: "digit", digit: event.key };
      } else {
        switch (event.key) {
          case ".":
            action = { type: "decimal" };
            break;
          case "+":
            action = { type: "operator", operator: "+" };
            break;
          case "-":
            action = { type: "operator", operator: "-" };
            break;
          case "*":
          case "x":
          case "X":
            action = { type: "operator", operator: "×" };
            break;
          case "/":
            action = { type: "operator", operator: "÷" };
            break;
          case "%":
            action = { type: "percent" };
            break;
          case "=":
          case "Enter":
            action = { type: "equals" };
            break;
          case "Backspace":
            action = { type: "backspace" };
            break;
          case "Escape":
          case "Delete":
            action = { type: "clear" };
            break;
          default:
            return;
        }
      }

      event.preventDefault();
      dispatch(action);
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const keys: {
    label: string;
    action: CalculatorAction;
    className?: string;
    ariaLabel?: string;
  }[] = [
    { label: "%", action: { type: "percent" }, className: functionClass },
    { label: "CE", action: { type: "clear-entry" }, className: functionClass },
    { label: "C", action: { type: "clear" }, className: functionClass },
    {
      label: "⌫",
      ariaLabel: "Backspace",
      action: { type: "backspace" },
      className: functionClass,
    },
    { label: "1/x", action: { type: "unary", operation: "reciprocal" }, className: functionClass },
    { label: "x²", action: { type: "unary", operation: "square" }, className: functionClass },
    { label: "√x", action: { type: "unary", operation: "sqrt" }, className: functionClass },
    { label: "÷", action: { type: "operator", operator: "÷" }, className: functionClass },
    ...["7", "8", "9"].map((digit) => ({
      label: digit,
      action: { type: "digit", digit } as CalculatorAction,
      className: digitClass,
    })),
    { label: "×", action: { type: "operator", operator: "×" }, className: functionClass },
    ...["4", "5", "6"].map((digit) => ({
      label: digit,
      action: { type: "digit", digit } as CalculatorAction,
      className: digitClass,
    })),
    { label: "−", action: { type: "operator", operator: "-" }, className: functionClass },
    ...["1", "2", "3"].map((digit) => ({
      label: digit,
      action: { type: "digit", digit } as CalculatorAction,
      className: digitClass,
    })),
    { label: "+", action: { type: "operator", operator: "+" }, className: functionClass },
    { label: "+/−", action: { type: "sign" }, className: functionClass },
    { label: "0", action: { type: "digit", digit: "0" }, className: digitClass },
    { label: ".", action: { type: "decimal" }, className: digitClass },
    {
      label: "=",
      action: { type: "equals" },
      className: `${keyClass} bg-primary text-primary-foreground hover:bg-primary/90`,
    },
  ];

  return (
    <Card className="max-w-4xl overflow-hidden rounded-2xl border-border/80 shadow-sm">
      <CardHeader className="border-b border-border/60 pb-4">
        <CardTitle className="flex items-center gap-2.5 text-base">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Calculator className="h-4 w-4" />
          </span>
          Calculator
        </CardTitle>
        <CardDescription>Standard calculator</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 p-4 sm:grid-cols-[minmax(0,2fr)_minmax(12rem,1fr)] sm:p-5">
        <div className="space-y-3">
          <div
            aria-label="Calculator display"
            aria-live="polite"
            className="flex min-h-24 flex-col items-end justify-center overflow-hidden rounded-lg border border-border bg-background px-4 py-3 text-right"
          >
            <p className="min-h-5 w-full truncate text-sm text-muted-foreground">
              {state.expression}
            </p>
            <p className="w-full truncate text-4xl font-semibold tabular-nums text-foreground sm:text-5xl">
              {state.display}
            </p>
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-3 text-xs"
              aria-label="Clear memory"
              disabled={state.memory === null}
              onClick={() => dispatch({ type: "memory", operation: "clear" })}
            >
              MC
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-3 text-xs"
              aria-label="Recall memory"
              disabled={state.memory === null}
              onClick={() => dispatch({ type: "memory", operation: "recall" })}
            >
              MR
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-3 text-xs"
              aria-label="Add to memory"
              onClick={() => dispatch({ type: "memory", operation: "add" })}
            >
              M+
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-3 text-xs"
              aria-label="Subtract from memory"
              onClick={() => dispatch({ type: "memory", operation: "subtract" })}
            >
              M−
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-3 text-xs"
              aria-label="Store in memory"
              onClick={() => dispatch({ type: "memory", operation: "store" })}
            >
              MS
            </Button>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {keys.map((key) => (
              <Button
                key={key.label}
                type="button"
                variant="outline"
                aria-label={key.ariaLabel ?? key.label}
                className={key.className}
                onClick={() => dispatch(key.action)}
              >
                {key.label}
              </Button>
            ))}
          </div>
        </div>

        <aside className="min-h-48 border-t border-border pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
          <div className="mb-3 flex gap-2 border-b border-border">
            <Button
              type="button"
              variant="ghost"
              className={`h-9 rounded-none px-2 text-sm ${
                state.panel === "history" ? "border-b-2 border-primary" : "text-muted-foreground"
              }`}
              onClick={() => dispatch({ type: "panel", panel: "history" })}
            >
              <History className="mr-1.5 h-4 w-4" />
              History
            </Button>
            <Button
              type="button"
              variant="ghost"
              className={`h-9 rounded-none px-2 text-sm ${
                state.panel === "memory" ? "border-b-2 border-primary" : "text-muted-foreground"
              }`}
              onClick={() => dispatch({ type: "panel", panel: "memory" })}
            >
              <MemoryStick className="mr-1.5 h-4 w-4" />
              Memory
            </Button>
          </div>

          {state.panel === "history" ? (
            state.history.length ? (
              <ul className="space-y-2">
                {state.history.map((item, index) => (
                  <li
                    key={`${item.expression}-${index}`}
                    className="rounded-md px-2 py-1.5 text-right hover:bg-muted/60"
                  >
                    <p className="text-xs text-muted-foreground">{item.expression}</p>
                    <p className="text-lg font-medium tabular-nums">{item.result}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-5 text-center text-sm text-muted-foreground">
                There’s no history yet.
              </p>
            )
          ) : state.memory === null ? (
            <p className="py-5 text-center text-sm text-muted-foreground">
              There’s nothing saved in memory.
            </p>
          ) : (
            <div className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2">
              <span className="text-xs text-muted-foreground">Stored value</span>
              <span className="font-medium tabular-nums">{formatNumber(state.memory)}</span>
            </div>
          )}
        </aside>
      </CardContent>
    </Card>
  );
}
