import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migrationSql = readFileSync(
  "drizzle/migrations/0002_add_print_order_file_copies.sql",
  "utf8",
);

describe("print order file copy count schema", () => {
  it("requires an integer copies value and defaults it to 1", () => {
    expect(migrationSql).toMatch(/ADD COLUMN copies integer NOT NULL DEFAULT 1/i);
  });

  it("limits each file to between 1 and 999 copies", () => {
    expect(migrationSql).toMatch(/CHECK\s*\(copies BETWEEN 1 AND 999\)/i);
  });
});